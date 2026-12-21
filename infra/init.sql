-- Only executed on first start of the dedicated local Compose volume.
CREATE SCHEMA echo_bootstrap;
CREATE TABLE echo_bootstrap.echo_local_marker (target text PRIMARY KEY);
INSERT INTO echo_bootstrap.echo_local_marker VALUES (current_database());
CREATE DATABASE orbyte_echo_test;
\connect orbyte_echo_test
CREATE SCHEMA echo_bootstrap;
CREATE TABLE echo_bootstrap.echo_local_marker (target text PRIMARY KEY);
INSERT INTO echo_bootstrap.echo_local_marker VALUES (current_database());
