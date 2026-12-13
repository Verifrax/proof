/* proof.verifrax.net: what only this host can check about itself. A real proof is made here, in the check, with a key that exists only for it. */
export async function check({ page, ok, at, base }) {
  const made = await page.evaluate(async () => {
    const Proof = await import("./assets/system/assets/proof.js");
    const signer = await Proof.generateSigner();
    const bytes = new TextEncoder().encode("a file for the check");
    const proof = await Proof.seal({ sha256: await Proof.sha256Hex(bytes), bytes: bytes.length, name: "check.txt", note: "made by the check", signer });
    return { proof, share: Proof.encodeShare(proof) };
  });
  const read = () => page.evaluate(() => ({
    report: window.verifrax.result(),
    word: (document.querySelector("#result .verdict-word") || {}).textContent || null,
    sha: (document.getElementById("fact-sha256") || {}).textContent || null,
    verify: (document.getElementById("verify-it") || {}).href || null,
    error: document.getElementById("instrument-error").hidden ? "" : document.getElementById("instrument-error").textContent
  }));
  await page.fill("#proof-in", JSON.stringify(made.proof));
  await page.waitForFunction(() => window.verifrax.result() !== null, null, { timeout: 15000 });
  let seen = await read();
  ok(`${at}: a pasted proof is read and its statements are shown`, seen.word === "WELL-FORMED" && seen.sha === made.proof.artifact.sha256 && seen.report.artifact.name === "check.txt");
  ok(`${at}: the page says it has not verified anything`, seen.report.verified_here === false && /does not verify/.test(await page.textContent("#result")));
  ok(`${at}: one step hands the same proof to the verifier`, seen.verify === `https://verify.verifrax.net/#p=${made.share}`, seen.verify || "");
  await page.fill("#proof-in", JSON.stringify({ ...made.proof, schema: "something.else" }));
  await page.waitForFunction(() => { const r = window.verifrax.result(); return r && r.well_formed === false; }, null, { timeout: 15000 });
  seen = await read();
  ok(`${at}: a malformed proof is called not valid, with the reason, and is not handed on`, seen.word === "NOT A VALID PROOF" && seen.report.errors.includes("E_SCHEMA") && seen.verify === null);
  await page.fill("#proof-in", "not json at all");
  await page.waitForFunction(() => !document.getElementById("instrument-error").hidden, null, { timeout: 15000 });
  seen = await read();
  ok(`${at}: text that is not a proof is refused in plain words and nothing is shown as a result`, /not valid JSON/.test(seen.error) && seen.report === null);
  await page.goto(`${base}/#p=${made.share}`, { waitUntil: "domcontentloaded" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.documentElement.dataset.ready === "true" && window.verifrax.result() !== null, null, { timeout: 90000 });
  seen = await read();
  ok(`${at}: a proof carried in the address is opened as it is`, seen.word === "WELL-FORMED" && seen.report.origin === "Opened from a link" && seen.sha === made.proof.artifact.sha256);
}
