import { test } from "node:test";
import assert from "node:assert/strict";
import { buildInstallments, nextInstallment, reminderDue, toPaise } from "../../lib/fees";
import { verifyCheckoutSignature, verifyWebhookSignature, hmacHex } from "../../lib/payments/signature";

test("installments sum exactly to the total (no lost paise)", () => {
  for (const [t, n] of [[10000, 3], [12000, 7], [999.99, 4], [1, 3]] as const) {
    const items = buildInstallments(t, n, "2027-01-10");
    assert.equal(items.reduce((a, i) => a + toPaise(i.amount), 0), toPaise(t));
    assert.equal(items.length, n);
  }
});
test("installment due dates step by the interval", () => {
  const d = buildInstallments(9000, 3, "2027-01-31", 30).map((i) => i.due_date);
  assert.deepEqual(d, ["2027-01-31", "2027-03-02", "2027-04-01"]);
});
test("invalid plans rejected", () => { assert.throws(() => buildInstallments(0, 1, "2027-01-01")); assert.throws(() => buildInstallments(100, 0, "2027-01-01")); assert.throws(() => buildInstallments(100, 25, "2027-01-01")); });
test("nextInstallment tracks partial payments", () => {
  const items = [{ amount: 4000, due_date: "2027-01-10" }, { amount: 4000, due_date: "2027-02-10" }];
  assert.deepEqual(nextInstallment(items, 0, "2027-03-01"), { due_date: "2027-01-10", outstanding: 4000 });
  assert.deepEqual(nextInstallment(items, 1500, "2027-03-01"), { due_date: "2027-01-10", outstanding: 2500 });
  assert.deepEqual(nextInstallment(items, 4000, "2027-03-01"), { due_date: "2027-02-10", outstanding: 4000 });
  assert.equal(nextInstallment(items, 8000, "2027-03-01"), null);
});
test("reminder cadence", () => {
  assert.equal(reminderDue("2027-01-10", "2027-01-07"), "upcoming");
  assert.equal(reminderDue("2027-01-10", "2027-01-10"), "due_today");
  assert.equal(reminderDue("2027-01-10", "2027-01-17"), "overdue");
  assert.equal(reminderDue("2027-01-10", "2027-01-12"), null);
  assert.equal(reminderDue("2027-01-10", "2027-01-05"), null);
});
test("checkout signature: valid accepted, tampered/forged rejected", () => {
  const secret = "test_secret"; const sig = hmacHex(secret, "order_1|pay_1");
  assert.equal(verifyCheckoutSignature("order_1", "pay_1", sig, secret), true);
  assert.equal(verifyCheckoutSignature("order_1", "pay_2", sig, secret), false);   // different payment id
  assert.equal(verifyCheckoutSignature("order_2", "pay_1", sig, secret), false);   // different order
  assert.equal(verifyCheckoutSignature("order_1", "pay_1", sig, "other"), false);  // wrong secret
  assert.equal(verifyCheckoutSignature("order_1", "pay_1", "", secret), false);
  assert.equal(verifyCheckoutSignature("order_1", "pay_1", "zz", secret), false);
  assert.equal(verifyCheckoutSignature("order_1", "pay_1", sig.slice(2), secret), false);
});
test("webhook signature over the raw body", () => {
  const body = '{"event":"payment.captured"}'; const sig = hmacHex("whsec", body);
  assert.equal(verifyWebhookSignature(body, sig, "whsec"), true);
  assert.equal(verifyWebhookSignature(body + " ", sig, "whsec"), false);
  assert.equal(verifyWebhookSignature(body, null, "whsec"), false);
});
