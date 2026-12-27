const assert = require("assert");
const fs = require("fs");
const appPath = ["src/portagov/App.tsx", "developer-items5660.patch"].find((f) => fs.existsSync(f));
const app = appPath ? fs.readFileSync(appPath, "utf8").replace(/\r\n/g, "\n") : "";
const {
  DEVELOPER_ITEMS,
  apiGatewayProblems,
  rateLimitDecision,
  identityVerificationAnswer,
  paymentWebhookCheck,
  integrationHealthBoard,
  staffStrongAuthReadiness,
} = require("../src/portagov/developerCentre.ts");
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok", name); };
const NOW = Date.parse("2026-12-26T10:00:00Z");

t("items 56 to 60 listed once with honest wiring", () => {
  assert.deepStrictEqual(DEVELOPER_ITEMS.map((i) => i.item), [56, 57, 58, 59, 60]);
  assert.ok(DEVELOPER_ITEMS.every((i) => ["partial", "device draft"].includes(i.wiring)));
  for (const needle of ["DeveloperCentrePanel", "apiGatewayProblems", "identityVerificationAnswer", "paymentWebhookCheck", "integrationHealthBoard", "staffStrongAuthReadiness", "device draft", "never asked for",
    "expected_currency", "accountActive", "cannot check"]) {
    assert.ok(app.includes(needle), needle);
  }
});

const gateway = {
  owner: "Ministry of Commerce",
  environment: "production",
  key_id: "pg_live_abc123",
  scopes: ["application status", "document verification"],
  version: "v1",
  rate_limit_per_minute: 60,
  sandbox_tested: true,
  signed_webhooks: true,
  purpose: "Check application status for ministry cases",
  approved_by: "PortaGov approval recorded",
  direct_database_access: false,
  key_expires_at: NOW + 180 * 86400000,
};
t("56 gateway refuses secrets direct database access and untested production", () => {
  assert.deepStrictEqual(apiGatewayProblems(gateway, NOW), []);
  assert.deepStrictEqual(apiGatewayProblems({ ...gateway, environment: "sandbox", key_id: "pg_sandbox_abc123", sandbox_tested: false }, NOW), []);
  for (const bad of [
    null,
    { ...gateway, api_key: "made up secret value" },
    { ...gateway, secret: "made up secret value" },
    { ...gateway, connection_string: "postgres://example" },
    { ...gateway, direct_database_access: true },
    { ...gateway, direct_database_access: undefined },
    { ...gateway, key_id: "pg_sandbox_abc123" },
    { ...gateway, key_id: "" },
    { ...gateway, scopes: ["full citizen record"] },
    { ...gateway, scopes: [] },
    { ...gateway, scopes: ["application status", "application status"] },
    { ...gateway, version: "v9" },
    { ...gateway, rate_limit_per_minute: 0 },
    { ...gateway, rate_limit_per_minute: 601 },
    { ...gateway, rate_limit_per_minute: 1.5 },
    { ...gateway, sandbox_tested: false },
    { ...gateway, sandbox_tested: "yes" },
    { ...gateway, signed_webhooks: false },
    { ...gateway, approved_by: "not approved" },
    { ...gateway, approved_by: "Yet to be approved" },
    { ...gateway, approved_by: "pending" },
    { ...gateway, approved_by: "" },
    { ...gateway, "api-key": "made up value" },
    { ...gateway, apiKey: "made up value" },
    { ...gateway, API_KEY: "made up value" },
    { ...gateway, "api key": "made up value" },
    { ...gateway, client_secret: "made up value" },
    { ...gateway, clientSecret: "made up value" },
    { ...gateway, access_token: "made up value" },
    { ...gateway, authorization: "made up value" },
    { ...gateway, otp: "123456" },
    { ...gateway, "one-time-code": "123456" },
    { ...gateway, totp: "123456" },
    { ...gateway, privateKey: "made up value" },
    { ...gateway, "webhook-secret": "made up value" },
    { ...gateway, privatekey: "made up value" },
    { ...gateway, passphrase: "made up value" },
    { ...gateway, verification_code: "123456" },
    { ...gateway, verificationCode: "123456" },
    { ...gateway, auth_code: "123456" },
    { ...gateway, accessCode: "123456" },
    { ...gateway, security_code: "123456" },
    { ...gateway, passcode: "123456" },
    { ...gateway, seed_phrase: "made up value" },
    { ...gateway, approved_by: "To be confirmed by board" },
    { ...gateway, approved_by: "Will be approved by board" },
    { ...gateway, approved_by: "Approval forthcoming" },
    { ...gateway, approved_by: "will approve" },
    { ...gateway, approved_by: "Expected approver Jane Doe" },
    { ...gateway, signing_key: "made up value" },
    { ...gateway, signingKey: "made up value" },
    { ...gateway, "signing-key": "made up value" },
    { ...gateway, signingkey: "made up value" },
    { ...gateway, encryption_key: "made up value" },
    { ...gateway, encryptionKey: "made up value" },
    { ...gateway, master_key: "made up value" },
    { ...gateway, masterKey: "made up value" },
    { ...gateway, access_key: "made up value" },
    { ...gateway, accessKey: "made up value" },
    { ...gateway, cookie: "made up value" },
    { ...gateway, cookies: "made up value" },
    { ...gateway, session_cookie: "made up value" },
    { ...gateway, set_cookie: "made up value" },
    { ...gateway, session_id: "made up value" },
    { ...gateway, sessionId: "made up value" },
    { ...gateway, sessionid: "made up value" },
    { ...gateway, jwt: "made up value" },
    { ...gateway, jwt_value: "made up value" },
    { ...gateway, auth: "made up value" },
    { ...gateway, auth_key: "made up value" },
    { ...gateway, authKey: "made up value" },
    { ...gateway, auth_value: "made up value" },
    { ...gateway, auth_header: "made up value" },
    { ...gateway, basic_auth: "made up value" },
    { ...gateway, meta: { l1: { l2: { l3: { l4: { l5: { l6: { l7: { signing_key: "made up value" } } } } } } } } },
    { ...gateway, meta: [[[[[[[[{ session_id: "made up value" }]]]]]]]] },
    { ...gateway, meta: { nested: { apiKey: "made up value" } } },
    { ...gateway, meta: [{ accessToken: "made up value" }] },
    { ...gateway, key_expires_at: NOW - 1 },
    { ...gateway, key_expires_at: NOW + 800 * 86400000 },
    { ...gateway, owner: "" },
    { ...gateway, environment: "live" },
  ]) {
    assert.ok(apiGatewayProblems(bad, NOW).length > 0, JSON.stringify(bad));
  }
  assert.ok(apiGatewayProblems(gateway, NaN).length > 0);
  /* Public identifiers still pass: the public key id names the key,
     and a canonical recorded approval counts. Free text named
     approver blocks under the structural allowlist. */
  assert.deepStrictEqual(apiGatewayProblems({ ...gateway, public_key_id: "pg_live_abc123" }, NOW), []);
  assert.deepStrictEqual(apiGatewayProblems({ ...gateway, approved_by: "Approved by the board" }, NOW), []);
  assert.ok(apiGatewayProblems({ ...gateway, approved_by: "Approved by Jane Doe" }, NOW).length > 0);
  /* Nesting past the scan limit fails closed, even with no secret
     in it, instead of passing unscanned. */
  let deepBenign = { note: "made up" };
  for (let i = 0; i < 40; i++) deepBenign = { wrap: deepBenign };
  assert.ok(apiGatewayProblems({ ...gateway, meta: deepBenign }, NOW).length > 0);
  let deepSecret = { cookie: "made up value" };
  for (let i = 0; i < 8; i++) deepSecret = { wrap: deepSecret };
  assert.ok(apiGatewayProblems({ ...gateway, meta: deepSecret }, NOW).length > 0);
  assert.strictEqual(rateLimitDecision(0, 60).allowed, true);
  assert.strictEqual(rateLimitDecision(59, 60).remaining, 0);
  assert.strictEqual(rateLimitDecision(60, 60).allowed, false);
  assert.strictEqual(rateLimitDecision(61, 60).allowed, false);
  assert.strictEqual(rateLimitDecision(NaN, 60).allowed, false);
  assert.strictEqual(rateLimitDecision(0, 0).allowed, false);
  assert.strictEqual(rateLimitDecision(-1, 60).allowed, false);
});

const idRequest = {
  requester: "Ministry of Commerce",
  document_kind: "passport",
  document_reference: "DOC-REF-1",
  purpose: "Confirm document status for a ministry service",
  consent_recorded: true,
  citizen_record_scope: "least data",
};
const idDocument = {
  kind: "passport",
  verified: true,
  status: "verified",
  revoked: false,
  expires_at: NOW + 365 * 86400000,
  full_name: "Made Up Citizen",
  date_of_birth: "1990-01-01",
  national_id: "MADE-UP-ID-123",
  photo: "made up photo",
  address: "Made Up Street",
};
t("57 identity answer confirms status only and leaks no citizen detail", () => {
  const ok = identityVerificationAnswer(idRequest, idDocument, NOW);
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.status, "verified");
  const shown = JSON.stringify(ok);
  for (const leak of ["Made Up Citizen", "1990-01-01", "MADE-UP-ID-123", "made up photo", "Made Up Street"]) {
    assert.ok(!shown.includes(leak), leak);
  }
  assert.strictEqual(identityVerificationAnswer(idRequest, { ...idDocument, revoked: true }, NOW).status, "not verified");
  assert.strictEqual(identityVerificationAnswer(idRequest, { ...idDocument, verified: false }, NOW).status, "not verified");
  assert.strictEqual(identityVerificationAnswer(idRequest, { ...idDocument, expires_at: NOW - 1 }, NOW).status, "not verified");
  for (const bad of [
    [null, idDocument],
    [{ ...idRequest, consent_recorded: false }, idDocument],
    [{ ...idRequest, consent_recorded: "yes" }, idDocument],
    [{ ...idRequest, national_id: "MADE-UP-ID-123" }, idDocument],
    [{ ...idRequest, citizen_record_scope: "full" }, idDocument],
    [{ ...idRequest, document_reference: "" }, idDocument],
    [idRequest, null],
    [idRequest, { ...idDocument, kind: "birth certificate" }],
    [idRequest, { ...idDocument, expires_at: "junk" }],
  ]) {
    const r = identityVerificationAnswer(bad[0], bad[1], NOW);
    assert.strictEqual(r.ok, false, JSON.stringify(bad));
    assert.strictEqual(r.status, "cannot check");
  }
  assert.strictEqual(identityVerificationAnswer({ ...idRequest, consent_recorded: false, legal_basis_recorded: true }, idDocument, NOW).status, "verified");
  for (const status of ["Yet to be verified", "pending", "", "not verified", "awaiting verification", undefined]) {
    assert.strictEqual(identityVerificationAnswer(idRequest, { ...idDocument, status }, NOW).status, "not verified", String(status));
  }
  assert.strictEqual(identityVerificationAnswer({ ...idRequest, meta: { national_id: "MADE-UP-ID-123" } }, idDocument, NOW).ok, false);
  assert.strictEqual(identityVerificationAnswer({ ...idRequest, "api-key": "made up value" }, idDocument, NOW).ok, false);
  assert.strictEqual(identityVerificationAnswer(idRequest, idDocument, NaN).status, "not verified");
});

const webhook = {
  event_id: "evt-1",
  signed: true,
  signature_algorithm: "hmac-sha256",
  payload_hash: "hash-1",
  sent_at: NOW,
  billing_number: "BILL-1",
  amount: 25,
  expected_amount: 25,
  currency: "USD",
  expected_currency: "USD",
  status: "confirmed",
  provider: "MTN MoMo",
};
t("58 payment webhook is signed fresh idempotent and replay protected", () => {
  assert.strictEqual(paymentWebhookCheck(webhook, [], NOW).accept, true);
  const dup = paymentWebhookCheck(webhook, ["evt-1"], NOW);
  assert.strictEqual(dup.accept, false);
  assert.strictEqual(dup.duplicate, true);
  for (const bad of [
    null,
    { ...webhook, signed: false },
    { ...webhook, signature_algorithm: "md5" },
    { ...webhook, signature_algorithm: "" },
    { ...webhook, webhook_secret: "made up secret value" },
    { ...webhook, sent_at: NOW - 6 * 60000 },
    { ...webhook, sent_at: NOW + 6 * 60000 },
    { ...webhook, sent_at: "junk" },
    { ...webhook, event_id: "" },
    { ...webhook, payload_hash: "" },
    { ...webhook, billing_number: "" },
    { ...webhook, amount: 0 },
    { ...webhook, amount: 24 },
    { ...webhook, expected_amount: undefined },
    { ...webhook, expected_amount: null },
    { ...webhook, expected_amount: 0 },
    { ...webhook, expected_amount: -25 },
    { ...webhook, expected_currency: undefined },
    { ...webhook, expected_currency: "" },
    { ...webhook, expected_currency: "LRD" },
    { ...webhook, amount: 1000000 },
    { ...webhook, "webhook-secret": "made up value" },
    { ...webhook, meta: { access_token: "made up value" } },
    { ...webhook, currency: "EUR" },
    { ...webhook, status: "paid maybe" },
    { ...webhook, provider: "Made Up Pay" },
  ]) {
    assert.strictEqual(paymentWebhookCheck(bad, [], NOW).accept, false, JSON.stringify(bad));
  }
  assert.strictEqual(paymentWebhookCheck(webhook, null, NOW).accept, false);
  assert.strictEqual(paymentWebhookCheck(webhook, [], NaN).accept, false);
  assert.strictEqual(paymentWebhookCheck({ ...webhook, currency: "LRD", expected_currency: "LRD", provider: "Orange Money", status: "refunded" }, [], NOW).accept, true);
});

t("59 health board sorts worst first and claims nothing without rows", () => {
  const rows = [
    { ministry: "Ministry A", interface_id: "application status", last_success_at: new Date(NOW - 3600000).toISOString(), failures: 0, retry_queue: 0 },
    { ministry: "Ministry B", interface_id: "payment confirmation", last_success_at: new Date(NOW - 30 * 3600000).toISOString(), failures: 2, retry_queue: 3 },
    { ministry: "Ministry C", interface_id: "document verification", last_success_at: new Date(NOW - 200 * 3600000).toISOString(), failures: 40, retry_queue: 9 },
  ];
  const ok = integrationHealthBoard(rows, NOW);
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.healthy, 1);
  assert.strictEqual(ok.degraded, 1);
  assert.strictEqual(ok.down, 1);
  assert.strictEqual(ok.rows[0].ministry, "Ministry C");
  assert.strictEqual(ok.rows[2].state, "healthy");
  for (const bad of [
    null,
    [],
    [{ ...rows[0], ministry: "" }],
    [{ ...rows[0], interface_id: "full citizen record" }],
    [{ ...rows[0], failures: -1 }],
    [{ ...rows[0], failures: "" }],
    [{ ...rows[0], retry_queue: "" }],
    [{ ...rows[0], failures: "0" }],
    [{ ...rows[0], last_success_at: "cannot check" }],
    [{ ...rows[0], last_success_at: "" }],
    [{ ...rows[0], retry_queue: 1.5 }],
    [{ ...rows[0], last_success_at: "junk" }],
    [{ ...rows[0], last_success_at: new Date(NOW + 3600000).toISOString() }],
    [rows[0], rows[0]],
  ]) {
    assert.strictEqual(integrationHealthBoard(bad, NOW).ok, false, JSON.stringify(bad));
  }
  assert.strictEqual(integrationHealthBoard(rows, NaN).ok, false);
});

const officer = {
  role: "institution officer",
  status: "active",
  passkey_count: 1,
  authenticator_enrolled: false,
  recovery_codes_recorded: true,
  enrolled_at: NOW - 86400000,
  device_name: "Officer phone",
  two_factor: true,
};
t("60 strong sign in needs passkey or authenticator plus recovery codes", () => {
  assert.strictEqual(staffStrongAuthReadiness(officer, NOW).ready, true);
  assert.strictEqual(staffStrongAuthReadiness({ ...officer, passkey_count: 0, authenticator_enrolled: true }, NOW).ready, true);
  assert.strictEqual(staffStrongAuthReadiness({ ...officer, authenticator_enrolled: true }, NOW).methods, 2);
  const emailOnly = staffStrongAuthReadiness({ ...officer, passkey_count: 0 }, NOW);
  assert.strictEqual(emailOnly.ready, false);
  assert.ok(emailOnly.blockers.join(" ").includes("Email sign in codes alone"));
  for (const bad of [
    null,
    { ...officer, role: "citizen" },
    { ...officer, role: "" },
    { ...officer, passkey_count: "1" },
    { ...officer, authenticator_enrolled: "yes", passkey_count: 0 },
    { ...officer, recovery_codes_recorded: false },
    { ...officer, totp_secret: "made up secret value" },
    { ...officer, private_key: "made up secret value" },
    { ...officer, one_time_code: "123456" },
    { ...officer, credential_revoked: true },
    { ...officer, device_name: "" },
    { ...officer, enrolled_at: NOW + 86400000 },
    { ...officer, status: "suspended" },
    { ...officer, status: "Yet to be approved" },
    { ...officer, status: "pending" },
    { ...officer, status: "" },
    { ...officer, status: undefined },
    { ...officer, "one-time-code": "123456" },
    { ...officer, meta: { privateKey: "made up value" } },
  ]) {
    assert.strictEqual(staffStrongAuthReadiness(bad, NOW).ready, false, JSON.stringify(bad));
  }
  assert.strictEqual(staffStrongAuthReadiness(officer, NaN).ready, false);
});

t("56 secret guard general key token, missing labels and unicode lookalikes", () => {
  const labels = [
    "keys", "tenant_keys", "custom_key_id", "customKeyValue", "key_material",
    "key_data", "key_pair", "keyring", "keystore", "key2", "key_1",
    "key_id_value", "pwd", "pass_word", "oauth", "hmac",
    "proxy_authorization", "auth2", "session2",
    "k\u0435y", "api_k\u0435y", "\uff4bey", "passw\u043erd", "s\u0435cret",
    "key\u200bvalue", "tenantKeys", "customkeyvalue",
  ];
  for (const label of labels) {
    const bad = { ...gateway, meta: { [label]: "made up value" } };
    assert.ok(apiGatewayProblems(bad, NOW).length > 0, label);
  }
  /* Named public exceptions and benign words still pass. */
  assert.deepStrictEqual(apiGatewayProblems({ ...gateway, public_key: "made up public" }, NOW), []);
  assert.deepStrictEqual(apiGatewayProblems({ ...gateway, key_status: "active" }, NOW), []);
  assert.deepStrictEqual(apiGatewayProblems({ ...gateway, meta: { authorised: true, authenticator_enrolled: true } }, NOW), []);
  /* Unknown benign labels refuse too: allowlist, not denylist. */
  for (const label of ["keyboard", "monkey", "zebra_field", "note"]) {
    assert.ok(apiGatewayProblems({ ...gateway, meta: { [label]: "made up" } }, NOW).length > 0, label);
  }
  /* Gateway approval uses the same exact finished forms. */
  for (const bad of ["If Jane Doe approved", "Jane Doe may have approved",
    "Approved by Jane Doe withdrawn", "Draft approval recorded",
    "Approved by placeholder", "Jane Doe approved tomorrow"]) {
    assert.ok(apiGatewayProblems({ ...gateway, approved_by: bad }, NOW).length > 0, bad);
  }
});

t("56 code labels key containers standalone labels and boolean secrets refuse", () => {
  const labels = [
    "pass_code", "recovery_code", "mfa_code", "backup_code",
    "passcode", "recoverycode", "mfacode", "backupcode",
    "passCode", "recoveryCode", "mfaCode", "backupCode",
    "pass-code", "recovery code", "PASS_CODE", "pass_code2",
    "reset_code", "login_code", "session_code", "secret_code",
    "private_code", "pin_code", "two_factor_code", "confirmation_code",
    "activation_code", "invite_code", "code", "codes", "code_value",
    "codeValue", "codevalue", "codes_value", "recovery_codes",
    "c\u043ede", "pass_c\u043ede", "keyvault", "keybox", "keydump",
    "key_vault", "key_box", "key_dump", "keyVault", "keyBox",
    "keyDump", "keysafe", "keylocker", "keywallet", "keycache",
    "keyarchive", "keybackup", "keyexport", "keybundle",
    "keycontainer", "keystorage", "vaultkey", "vault", "vault_value",
    "cipher", "ciphertext", "cipher_text", "cipherValue", "salt",
    "salt_value", "saltValue", "saltvalue", "password_salt",
    "salted_hash", "seed", "seed_value", "seedValue", "seedvalue",
    "totp_seed", "entropy", "entropy_value", "entropyValue",
    "entropyvalue", "nonce", "nonce_value", "pepper", "plaintext",
    "keystream", "iv", "iv_value", "initialization_vector",
    "initialisation_vector", "passkey", "authenticator",
    "signature", "signature_value", "recovery_phrase",
    "backup_phrase", "db_url", "database_uri", "connection_url",
    "dsn", "psk", "encryption_value", "decryption_value",
    "signing_value", "verification_value", "authentication_value",
  ];
  for (const label of labels) {
    const bad = { ...gateway, meta: { [label]: "made up value" } };
    assert.ok(apiGatewayProblems(bad, NOW).length > 0, label);
    const nested = { ...gateway, meta: { wrap: { [label]: "made up value" } } };
    assert.ok(apiGatewayProblems(nested, NOW).length > 0, "nested " + label);
  }
  /* A boolean on a secret label refuses, true and false alike. */
  for (const label of ["api_key", "pass_code", "keyvault", "cipher",
    "salt", "seed", "entropy", "secret", "password"]) {
    for (const value of [true, false]) {
      const bad = { ...gateway, meta: { [label]: value } };
      assert.ok(apiGatewayProblems(bad, NOW).length > 0, label + " " + value);
    }
  }
  assert.ok(apiGatewayProblems({ ...gateway, api_key: true }, NOW).length > 0);
  assert.ok(apiGatewayProblems({ ...gateway, api_key: false }, NOW).length > 0);
  /* Public identifiers, public metadata codes and recorded
     evidence still pass. */
  assert.deepStrictEqual(apiGatewayProblems({ ...gateway, key_id: "pg_live_abc123" }, NOW), []);
  assert.deepStrictEqual(apiGatewayProblems({ ...gateway, public_key: "made up public" }, NOW), []);
  assert.deepStrictEqual(apiGatewayProblems({ ...gateway, public_key_id: "pg_live_abc123" }, NOW), []);
  assert.deepStrictEqual(apiGatewayProblems({ ...gateway, idempotency_key: "key-1" }, NOW), []);
  for (const label of ["country_code", "currency_code", "language_code",
    "status_code", "error_code", "countrycode", "currencycode",
    "statuscode", "payload_hash",
    "signature_algorithm", "passkey_status", "encryption_algorithm",
    "signing_algorithm", "verification_status",
    "authentication_method", "client_id"]) {
    const ok = { ...gateway, meta: { [label]: "made up" } };
    assert.deepStrictEqual(apiGatewayProblems(ok, NOW), [], label);
  }
  assert.deepStrictEqual(apiGatewayProblems(
    { ...gateway, meta: { recovery_codes_recorded: true, api_key_present: true,
      code_present: true, passkey_count: 1, authorised: true,
      authenticator_enrolled: true } }, NOW), []);
  /* Evidence labels carrying text that could be the secret refuse. */
  for (const label of ["recovery_codes_recorded", "api_key_present",
    "code_present", "passkey_count"]) {
    const bad = { ...gateway, meta: { [label]: "123456" } };
    assert.ok(apiGatewayProblems(bad, NOW).length > 0, label);
  }
  /* Gateway approval reserves the qualifier class too. */
  for (const bad of ["Approved by Jane Doe Subject",
    "Approved by Subject Review", "Future Board approved",
    "Approved by Jane Ratification", "Approved by Review Board",
    "Approved by Mary Jane Doe"]) {
    assert.ok(apiGatewayProblems({ ...gateway, approved_by: bad }, NOW).length > 0, bad);
  }
  assert.deepStrictEqual(
    apiGatewayProblems({ ...gateway, approved_by: "Approved by PortaGov" }, NOW), []);
  assert.ok(apiGatewayProblems(
    { ...gateway, approved_by: "Approved by Jane Doe" }, NOW).length > 0);
  /* Staff readiness refuses the same classes. */
  assert.strictEqual(staffStrongAuthReadiness(
    { ...officer, recovery_code: "123456" }, NOW).ready, false);
  assert.strictEqual(staffStrongAuthReadiness(
    { ...officer, pass_code: "123456" }, NOW).ready, false);
  assert.strictEqual(staffStrongAuthReadiness(officer, NOW).ready, true);
});

t("56 passphrase magic link webauthn and key bag pool labels refuse", () => {
  const labels = [
    "pass_phrase", "passphrase", "passPhrase", "pass-phrase",
    "pass phrase", "PASS_PHRASE", "pass_phrase2", "user_pass_phrase",
    "pass_phrase_value", "keybag", "keypool", "key_bag", "key_pool",
    "keyBag", "keyPool", "key-bag", "key pool", "KEYBAG", "keybag2",
    "keypool2", "keysbag", "keyspool", "bagkey", "poolkey",
    "keybucket", "keycabinet", "keychest", "keycrate", "keydrawer",
    "keyshelf", "keyrack", "keystack", "keycluster", "keytank",
    "keywarehouse", "keydepot", "magic_link", "magiclink",
    "magicLink", "magic-link", "magic link", "MAGIC_LINK",
    "magic_link2", "magic_link_value", "magic_link_url",
    "webauthn", "web_authn", "webauthn_value", "webauthn2",
    "webAuthn", "webauthn_secret", "webauthn_token",
  ];
  for (const label of labels) {
    for (const value of ["made up value", true, false, 123]) {
      const bad = { ...gateway, meta: { [label]: value } };
      assert.ok(apiGatewayProblems(bad, NOW).length > 0, label + " " + value);
      const nested = { ...gateway, meta: { wrap: { [label]: value } } };
      assert.ok(apiGatewayProblems(nested, NOW).length > 0, "nested " + label);
    }
  }
  for (const label of ["key_id", "public_key_id", "public_key",
    "idempotency_key", "passphrase_status", "magic_link_status",
    "webauthn_status", "webauthn_credential_id",
    "client_id", "country_code"]) {
    const ok = { ...gateway, meta: { [label]: "made up" } };
    assert.deepStrictEqual(apiGatewayProblems(ok, NOW), [], label);
  }
  for (const bad of ["Approved by Jane Forum", "Forum Doe approved",
    "Approved by Jane Court", "Court Doe approved",
    "Approved by Jane Doe", "Jane Doe approved",
    "Approved by Jane Zebra", "Zebra Doe approved",
    "Approved by Jane Party", "Party Doe approved",
    "Approved by Jane Movement", "Movement Doe approved",
    "Approved by Jane Network", "Network Doe approved",
    "Approved by Jane Club", "Club Doe approved",
    "Approved by Jane Lodge", "Lodge Doe approved",
    "Approved by Jane Chapter", "Chapter Doe approved",
    "Approved by Jane Taskforce", "Taskforce Doe approved",
    "Approved by Jane Presidency", "Presidency Doe approved",
    "Approved by Jane Monarchy", "Monarchy Doe approved",
    "Approved by Jane Empire", "Empire Doe approved",
    "Approved by Jane Republic", "Republic Doe approved",
    "Approved by Jane State", "State Doe approved",
    "Approved by Jane Municipality", "Municipality Doe approved",
    "Approved by Jane District", "District Doe approved",
    "Approved by Jane County", "County Doe approved",
    "Approved by Jane Province", "Province Doe approved",
    "Approved by Jane Village", "Village Doe approved",
    "Approved by Jane Parish", "Parish Doe approved",
    "Approved by Jane Diocese", "Diocese Doe approved",
    "Approved by Jane Embassy", "Embassy Doe approved",
    "Approved by Jane Consulate", "Consulate Doe approved",
    "Approved by Jane Courtroom", "Courtroom Doe approved",
    "Approved by Jane Assent", "Assent Doe approved",
    "Approved by Jane Passage", "Passage Doe approved",
    "Approved by Jane Verdict", "Verdict Doe approved",
    "Approved by Jane Ruling", "Ruling Doe approved",
    "Approved by Jane Order", "Order Doe approved",
    "Approved by Jane Directive", "Directive Doe approved",
    "Approved by Jane Mandate", "Mandate Doe approved",
    "Approved by Jane Decree", "Decree Doe approved",
    "Approved by Jane Edict", "Edict Doe approved",
    "Approved by Jane Warrant", "Warrant Doe approved"]) {
    assert.ok(apiGatewayProblems({ ...gateway, approved_by: bad }, NOW).length > 0, bad);
  }
  /* FIX6 structural allowlist, Relay 7899: key containers, sign in
     links, assertions, tickets and pass credentials refuse top
     level and nested, text, boolean and numeric, and so does any
     unseen label. Public identifiers still pass above. */
  const fix6Labels = [
    "keytin", "keycan", "keycage", "keytub", "keyvat", "keydrum",
    "keybarrel", "keycarton", "key_tin", "keyTin", "keys_tin",
    "login_link", "signin_link", "sign_in_link", "reset_link",
    "one_time_link", "loginlink", "signInLink", "resetLink",
    "assertion", "saml_assertion", "client_assertion",
    "kerberos_ticket", "access_pass", "entry_pass", "gate_pass",
    "accessPass", "entry-pass", "gate pass", "zebra_field",
    "quokka_value", "keyboard", "monkey",
  ];
  for (const label of fix6Labels) {
    for (const value of ["made up value", true, false, 123]) {
      assert.ok(apiGatewayProblems({ ...gateway, [label]: value }, NOW).length > 0, label + " " + value);
      assert.ok(apiGatewayProblems({ ...gateway, meta: { wrap: { [label]: value } } }, NOW).length > 0, "nested " + label);
    }
  }
  assert.deepStrictEqual(apiGatewayProblems(
    { ...gateway, meta: { country_code: "LR", client_id: "made up", key_id: "pg_live_abc123" } }, NOW), []);
});
console.log(n + " developer items 56 to 60 tests passed");
