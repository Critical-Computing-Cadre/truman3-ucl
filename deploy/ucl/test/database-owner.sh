#!/bin/sh
# Runs once, when the database is first made. The owner runs migrations; the app login, truman_app,
# is made by the migrations themselves.
set -eu
psql -v ON_ERROR_STOP=1 --username truman --dbname truman \
  -v owner_password="$UCL_OWNER_PASSWORD" <<'SQL'
CREATE ROLE truman_owner LOGIN CREATEROLE PASSWORD :'owner_password';
CREATE DATABASE truman_study OWNER truman_owner;
SQL
