#!/bin/sh
# LocalStack runs this on every start. Its data does not survive a new container.
awslocal s3 mb s3://aletheia
