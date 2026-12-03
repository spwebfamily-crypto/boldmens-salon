#!/bin/sh
# End-to-end tests for the SumUp store API against the local Docker stack and the SumUp
# simulator. Run from the repo root after: docker compose -f docker/compose.yml up -d --build
set -u
COMPOSE="docker compose -f docker/compose.yml"
BASE="http://localhost:8090"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
PASS=0
FAIL=0

sql() { $COMPOSE exec -T db mariadb -ustore -pstore store -N -e "$1"; }
web() { $COMPOSE exec -T web sh -c "$1"; }
json() { python3 -c "import json,sys; d=json.load(sys.stdin); print($1)"; }
check() { # name, actual, expected — exactly three arguments, or the check itself fails
  if [ "$#" -ne 3 ]; then FAIL=$((FAIL + 1)); echo "  FAIL $1: check got $# arguments"; return; fi
  if [ "$2" = "$3" ]; then PASS=$((PASS + 1)); echo "  ok   $1"; else FAIL=$((FAIL + 1)); echo "  FAIL $1: got [$2], want [$3]"; fi
}
post() { curl -s -o $WORK/body.json -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d "$2" "$BASE$1"; }
customer='"customer":{"name":"Rui Teste","email":"rui@example.test","phone":"+351 912 000 000"},"language":"PT"'
checkout_id() { sql "SELECT sumup_checkout_id FROM orders WHERE reference='$1'"; }
order_status() { sql "SELECT status FROM orders WHERE reference='$1'"; }
qty() { sql "SELECT quantity FROM variants WHERE variant_id='$1'"; }
stub_set() { web "curl -s -X POST 'http://localhost/__sumup/_set?id=$1&status=$2' >/dev/null"; }
webhook() { BODY=$(printf '{"event_type":"CHECKOUT_STATUS_CHANGED","id":"%s"}' "$1"); post /api/webhook.php "$BODY"; }
# buy VARIANT QTY [EXTRA_LINE_JSON] — JSON is built with printf so the shell never brace-expands it
buy() { BODY=$(printf '{"lines":[{"variantId":"%s","quantity":%s%s}],%s%s}' "$1" "$2" "${3:-}" "$customer" "${4:-}"); post /api/checkout.php "$BODY"; }
clear_pending() { sql "UPDATE orders SET status='cancelled' WHERE status='pending'"; }
mails() { web "grep -c \"$1\" /tmp/mail.log || true"; }

echo "waiting for the database..."
for i in $(seq 1 30); do sql "SELECT 1" >/dev/null 2>&1 && break; sleep 2; done

echo "reset"
sql "DELETE FROM order_lines; DELETE FROM orders; UPDATE variants SET price_cents=0, quantity=0;
     UPDATE variants SET price_cents=2500, quantity=2 WHERE variant_id='bone-creme';
     UPDATE variants SET price_cents=6500, quantity=1 WHERE variant_id='casaco-preto-m';"
web "rm -f /tmp/sumup-stub.json /tmp/mail.log"

echo "catalog"
curl -s "$BASE/api/catalog.php?lang=EN" > $WORK/catalog.json
check "only priced products are listed" "$(json "','.join(p['handle'] for p in d['products'])" < $WORK/catalog.json)" "bone-creme,casaco-preto"
check "names follow the language" "$(json "d['products'][0]['name']" < $WORK/catalog.json)" "Cream Cap"
check "price in euros" "$(json "d['products'][0]['price']['amount'] == 25" < $WORK/catalog.json)" "True"
check "unpriced sizes are hidden" "$(json "[v['size'] for v in d['products'][1]['variants']]" < $WORK/catalog.json)" "['M']"
check "stock is exposed" "$(json "d['products'][0]['variants'][0]['quantityAvailable']" < $WORK/catalog.json)" "2"

echo "checkout validation"
BAD_EMAIL='{"lines":[{"variantId":"bone-creme","quantity":1}],"customer":{"name":"A","email":"nope","phone":"+351912000000"}}'
check "rejects a bad email" "$(post /api/checkout.php "$BAD_EMAIL")" "400"
check "rejects an unknown product" "$(buy x 1)" "400"
check "refuses to oversell" "$(buy bone-creme 3)" "409"
check "says how many are left" "$(json "d['error']['quantityAvailable']" < $WORK/body.json)" "2"

echo "checkout -> paid"
check "creates the checkout" "$(buy bone-creme 2 ',"price":1')" "200"
REF1=$(json "d['reference']" < $WORK/body.json)
check "returns the SumUp page" "$(json "d['url'].startswith('https://checkout.sumup.test/pay/')" < $WORK/body.json)" "True"
web "curl -s http://localhost/__sumup/_last" > $WORK/last.json
check "server-side price ignores the browser" "$(json "d['amount'] == 50" < $WORK/last.json)" "True"
check "sends EUR" "$(json "d['currency']" < $WORK/last.json)" "EUR"
check "hosted checkout on" "$(json "d['hosted_checkout']['enabled']" < $WORK/last.json)" "True"
check "redirects back to the store" "$(json "d['redirect_url']" < $WORK/last.json)" "$BASE/secret?order=$REF1"
check "has an expiry" "$(json "'valid_until' in d" < $WORK/last.json)" "True"
check "stock is reserved" "$(qty bone-creme)" "0"
CO1=$(checkout_id "$REF1")
stub_set "$CO1" PAID
check "webhook answers 204" "$(webhook "$CO1")" "204"
check "order is paid" "$(order_status "$REF1")" "paid"
check "stock stays sold" "$(qty bone-creme)" "0"
check "salon email sent" "$(web "grep -c 'Nova encomenda paga' /tmp/mail.log")" "1"
check "customer email sent" "$(web "grep -c 'Obrigado pela sua compra' /tmp/mail.log")" "1"
webhook "$CO1" >/dev/null
check "duplicate webhook sends no second email" "$(web "grep -c 'Nova encomenda paga' /tmp/mail.log")" "1"
check "order is marked as notified" "$(sql "SELECT notified_at IS NOT NULL FROM orders WHERE reference='$REF1'")" "1"
EXP=$(sql "SELECT DATE_FORMAT(expires_at, '%Y-%m-%dT%H:%i:%sZ') FROM orders WHERE reference='$REF1'")
check "SumUp closes 5 minutes before the reservation ends" "$(python3 -c "import json,datetime as d; v=json.load(open('$WORK/last.json'))['valid_until']; f=lambda x: d.datetime.strptime(x,'%Y-%m-%dT%H:%M:%SZ'); print(int((f('$EXP')-f(v)).total_seconds()))")" "300"

echo "email retry"
sql "UPDATE orders SET notified_at=NULL WHERE reference='$REF1'"
curl -s "$BASE/api/order.php?ref=$REF1" >/dev/null
check "unsent order email is retried" "$(web "grep -c 'Nova encomenda paga' /tmp/mail.log")" "2"
check "retried email marks the order notified" "$(sql "SELECT notified_at IS NOT NULL FROM orders WHERE reference='$REF1'")" "1"

echo "checkout -> failed"
buy casaco-preto-m 1 >/dev/null
REF2=$(json "d['reference']" < $WORK/body.json)
check "size reserved" "$(qty casaco-preto-m)" "0"
stub_set "$(checkout_id "$REF2")" FAILED
webhook "$(checkout_id "$REF2")" >/dev/null
check "failed payment cancels" "$(order_status "$REF2")" "cancelled"
check "stock comes back" "$(qty casaco-preto-m)" "1"

echo "reservation expiry"
buy casaco-preto-m 1 >/dev/null
REF3=$(json "d['reference']" < $WORK/body.json)
sql "UPDATE orders SET expires_at = UTC_TIMESTAMP() - INTERVAL 1 MINUTE WHERE reference='$REF3'"
curl -s "$BASE/api/catalog.php" >/dev/null
check "expired reservation released" "$(order_status "$REF3")" "expired"
check "expired stock comes back" "$(qty casaco-preto-m)" "1"

echo "missed webhook"
buy casaco-preto-m 1 >/dev/null
REF4=$(json "d['reference']" < $WORK/body.json)
stub_set "$(checkout_id "$REF4")" PAID
check "order page confirms with SumUp" "$(curl -s "$BASE/api/order.php?ref=$REF4" | json "d['status']")" "paid"

echo "paid, webhook missed, reservation time runs out"
clear_pending
sql "UPDATE variants SET quantity=2 WHERE variant_id='casaco-preto-m'"
buy casaco-preto-m 1 >/dev/null
REF5=$(json "d['reference']" < $WORK/body.json)
stub_set "$(checkout_id "$REF5")" PAID
sql "UPDATE orders SET expires_at = UTC_TIMESTAMP() - INTERVAL 1 MINUTE WHERE reference='$REF5'"
curl -s "$BASE/api/catalog.php" >/dev/null
check "expiry asks SumUp first and keeps the paid order" "$(order_status "$REF5")" "paid"
check "paid stock is not put back on sale" "$(qty casaco-preto-m)" "1"

echo "late payment after the unit was resold"
clear_pending
sql "UPDATE variants SET quantity=1 WHERE variant_id='casaco-preto-m'"
buy casaco-preto-m 1 >/dev/null
REF6=$(json "d['reference']" < $WORK/body.json)
CO6=$(checkout_id "$REF6")
sql "UPDATE orders SET expires_at = UTC_TIMESTAMP() - INTERVAL 1 MINUTE WHERE reference='$REF6'"
buy casaco-preto-m 1 >/dev/null
check "the unit was resold" "$(qty casaco-preto-m)" "0"
stub_set "$CO6" PAID
check "late webhook is accepted" "$(webhook "$CO6")" "204"
check "late payment is recorded as paid" "$(order_status "$REF6")" "paid"
check "stock goes negative to show the oversell" "$(qty casaco-preto-m)" "-1"
check "salon is warned to check stock" "$(mails 'ATENÇÃO')" "1"

echo "abandoned payment, buying again"
clear_pending
sql "UPDATE variants SET quantity=1 WHERE variant_id='bone-preto'; UPDATE variants SET price_cents=2500 WHERE variant_id='bone-preto'"
buy bone-preto 1 >/dev/null
REF7=$(json "d['reference']" < $WORK/body.json)
check "same customer can retry with their own reservation" "$(buy bone-preto 1 '' ",\"replaceReference\":\"$REF7\"")" "200"
check "the abandoned order is cancelled" "$(order_status "$REF7")" "cancelled"
check "the retry holds the unit" "$(qty bone-preto)" "0"
REF8=$(json "d['reference']" < $WORK/body.json)
OTHER=$(printf '{"lines":[{"variantId":"bone-preto","quantity":1}],"customer":{"name":"Outro","email":"outro@example.test","phone":"+351 913 000 000"},"language":"PT","replaceReference":"%s"}' "$REF8")
check "someone else cannot cancel that reservation" "$(post /api/checkout.php "$OTHER")" "409"
check "their reservation stays" "$(order_status "$REF8")" "pending"

echo "abuse limits"
clear_pending
sql "UPDATE variants SET quantity=50 WHERE variant_id='meias-bold'; UPDATE variants SET price_cents=1200 WHERE variant_id='meias-bold'"
PLAIN=$(printf '{"lines":[{"variantId":"meias-bold","quantity":1}],%s}' "$customer")
check "only JSON requests are accepted" "$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: text/plain' -d "$PLAIN" "$BASE/api/checkout.php")" "415"
check "at most 5 of one item per order" "$(buy meias-bold 6)" "400"
buy meias-bold 1 >/dev/null
buy meias-bold 1 >/dev/null
check "a third open order from the same customer is refused" "$(buy meias-bold 1)" "429"
clear_pending

echo "SumUp down"
sql "UPDATE variants SET quantity=1 WHERE variant_id='bone-creme'"
web "curl -s -X POST http://localhost/__sumup/_fail >/dev/null"
check "reports the provider error" "$(buy bone-creme 1)" "502"
check "stock is given back" "$(qty bone-creme)" "1"

echo "hardening"
check "helpers are not served" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/bootstrap.php")" "403"
check "schema is not served" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/schema.sql")" "403"
OTHER_EVENT='{"event_type":"OTHER","id":"x"}'
check "unknown webhook events are ignored" "$(post /api/webhook.php "$OTHER_EVENT")" "204"
check "bad order reference" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/order.php?ref=../../etc")" "400"
check "GET on checkout is refused" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/checkout.php")" "405"

echo
echo "$PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
