process.env.PORT = process.env.PORT || "4326";
process.env.PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN || `http://127.0.0.1:${process.env.PORT}`;
process.env.ENABLE_LOCAL_TEST_LOGIN = "true";
process.env.ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
process.env.ADMIN_PASSWORD_HASH =
  process.env.ADMIN_PASSWORD_HASH || "pbkdf2$310000$local-test-placeholder$local-test-placeholder";

require("../server");
