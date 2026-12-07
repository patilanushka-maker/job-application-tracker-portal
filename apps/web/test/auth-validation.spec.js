const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  getUtf8ByteLength,
  validateLoginForm,
  validateRegisterForm,
} = require("../.test-dist/lib/auth-validation");

describe("Registration Form Validation", () => {
  it("accepts a valid registration form payload", () => {
    const errors = validateRegisterForm({
      fullName: "Anushka Sharma",
      email: "student@example.com",
      password: "StrongPassword123!",
      confirmPassword: "StrongPassword123!",
    });
    assert.deepEqual(errors, {});
  });

  it("rejects empty or whitespace-only fullName and invalid email", () => {
    const errors = validateRegisterForm({
      fullName: "   ",
      email: "invalid-email",
      password: "StrongPassword123!",
      confirmPassword: "StrongPassword123!",
    });
    assert.match(errors.fullName, /required/i);
    assert.match(errors.email, /valid email/i);
  });

  it("rejects short password (<8 chars) and passwords exceeding 72 UTF-8 bytes", () => {
    const shortErr = validateRegisterForm({
      fullName: "Anushka",
      email: "a@example.com",
      password: "short",
      confirmPassword: "short",
    });
    assert.match(shortErr.password, /at least 8 characters/i);

    const asciiLong = "a".repeat(73);
    const asciiErr = validateRegisterForm({
      fullName: "Anushka",
      email: "a@example.com",
      password: asciiLong,
      confirmPassword: asciiLong,
    });
    assert.match(asciiErr.password, /72 UTF-8 bytes/i);

    // 19 emojis = 19 characters, 76 UTF-8 bytes
    const multiByteLong = "😀".repeat(19);
    assert.equal(getUtf8ByteLength(multiByteLong), 76);
    const utf8Err = validateRegisterForm({
      fullName: "Anushka",
      email: "a@example.com",
      password: multiByteLong,
      confirmPassword: multiByteLong,
    });
    assert.match(utf8Err.password, /72 UTF-8 bytes/i);
  });

  it("rejects missing confirmPassword and password mismatch", () => {
    const missingConfirm = validateRegisterForm({
      fullName: "Anushka",
      email: "a@example.com",
      password: "Password123!",
      confirmPassword: "",
    });
    assert.match(missingConfirm.confirmPassword, /confirm your password/i);

    const mismatch = validateRegisterForm({
      fullName: "Anushka",
      email: "a@example.com",
      password: "Password123!",
      confirmPassword: "DifferentPassword!",
    });
    assert.match(mismatch.confirmPassword, /do not match/i);
  });
});

describe("Login Form Validation", () => {
  it("accepts valid login credentials", () => {
    const errors = validateLoginForm({
      email: "student@example.com",
      password: "Password123!",
    });
    assert.deepEqual(errors, {});
  });

  it("rejects missing/invalid email, empty password, and >72 UTF-8 byte password", () => {
    const emptyErr = validateLoginForm({ email: "", password: "" });
    assert.match(emptyErr.email, /required/i);
    assert.match(emptyErr.password, /required/i);

    const badEmailErr = validateLoginForm({
      email: "not-an-email",
      password: "Password123!",
    });
    assert.match(badEmailErr.email, /valid email/i);

    const longPwErr = validateLoginForm({
      email: "student@example.com",
      password: "😀".repeat(19),
    });
    assert.match(longPwErr.password, /72 UTF-8 bytes/i);
  });
});
