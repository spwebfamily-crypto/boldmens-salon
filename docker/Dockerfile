# Local copy of the Hostinger setup (Apache + PHP + .htaccess) for testing the store API.
FROM php:8.3-apache
RUN docker-php-ext-install pdo_mysql \
 && a2enmod rewrite \
 && sed -i 's/AllowOverride None/AllowOverride All/' /etc/apache2/apache2.conf \
 && echo 'sendmail_path = "tee -a /tmp/mail.log > /dev/null"' > /usr/local/etc/php/conf.d/mail.ini
