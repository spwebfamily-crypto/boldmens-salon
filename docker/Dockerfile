# Local copy of the Hostinger setup (Apache + PHP + .htaccess) for testing the store API.
FROM php:8.3-apache
RUN docker-php-ext-install pdo_mysql \
 && a2enmod rewrite \
 && sed -i 's/AllowOverride None/AllowOverride All/' /etc/apache2/apache2.conf \
 && printf '#!/bin/sh\n# Fake sendmail: accepts any flags (e.g. -f) and appends the message to a log.\ncat >> /tmp/mail.log\n' > /usr/local/bin/fake-sendmail \
 && chmod +x /usr/local/bin/fake-sendmail \
 && echo 'sendmail_path = /usr/local/bin/fake-sendmail' > /usr/local/etc/php/conf.d/mail.ini
