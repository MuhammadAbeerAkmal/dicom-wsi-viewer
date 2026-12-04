# Toolbox for the seed script: download, unpack, upload to S3
FROM alpine:3.22

RUN apk add --no-cache aws-cli curl unzip

COPY slides.txt seed.sh /seed/
ENTRYPOINT ["/bin/sh", "/seed/seed.sh"]
