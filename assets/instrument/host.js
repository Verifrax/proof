/*
 * proof.verifrax.net: what this host does.
 *
 * It reads a proof. Given a verifrax.proof.v1 object, by file, by paste or by link, it says what the proof
 * states and whether its form is valid, and hands it to the verifier in one step.
 * It does not verify. A statement shown here is the signer's statement until verify.verifrax.net has checked it.
 * Nothing is uploaded: a proof opened by link travels in the part of the address that browsers do not send.
 */
import { start } from "../system/system.js";

const VERIFY = "https://verify.verifrax.net/";
const FRONT_DOOR = "https://www.verifrax.net/next/#seal";
const FORM_ERRORS = {
  E_NOT_AN_OBJECT: "it is not an object",
  E_SCHEMA: "it does not name the schema verifrax.proof.v1",
  E_UNKNOWN_FIELD: "it carries a field the format does not know",
  E_ARTIFACT_SHA256: "the file's fingerprint is missing or malformed",
  E_ARTIFACT_BYTES: "the file's size is malformed",
  E_ARTIFACT_NAME: "the file's name is malformed"
};

start({
  name: "proof.verifrax.net",
  role: "proof",
  async instrument({ ui, Proof, controls }) {
    const { h } = ui;
    const paste = ui.field({ id: "proof-in", label: "Or paste the proof", rows: 5, placeholder: '{ "schema": "verifrax.proof.v1", … }' });
    controls.append(
      ui.row(...ui.fileButton("Choose proof", (file) => fromFile(file), { accept: ".json,application/json", primary: true, id: "file-proof" }),
        ui.link("Make one", FRONT_DOOR, { id: "make-one" })),
      paste.el,
      ui.note("Drop works anywhere on this page. Format: ", h("a", { href: "assets/system/proof.schema.json" }, "schema"), "."));

    function show(proof, origin) {
      ui.showError("");
      const errors = Proof.validateShape(proof);
      const artifact = (proof && proof.artifact) || {};
      const claim = (proof && proof.claim) || {};
      const signer = (proof && proof.signer) || {};
      let share = null;
      try { share = Proof.encodeShare(proof); } catch { share = null; }
      const wellFormed = errors.length === 0;
      const report = { origin, well_formed: wellFormed, errors, schema: proof && proof.schema, artifact, claim, signer: { alg: signer.alg, key_id: signer.key_id }, verified_here: false };
      ui.setResult([
        ui.verdict({
          kicker: origin,
          word: wellFormed ? "WELL-FORMED" : "NOT A VALID PROOF",
          tone: wellFormed ? "self" : "failed",
          line: wellFormed
            ? "This is what the proof states. Nothing here has been verified yet."
            : `Its form is not valid: ${errors.map((e) => FORM_ERRORS[e] || e).join("; ")}.`
        }),
        ui.facts([
          ["File", artifact.name],
          ["Size", Number.isFinite(artifact.bytes) ? ui.fmtBytes(artifact.bytes) : null],
          ["Fingerprint", artifact.sha256 ? h("span", { class: "mono", id: "fact-sha256" }, artifact.sha256) : null],
          ["Claim", claim.type],
          ["Stated time", claim.created_at ? `${ui.fmtTime(claim.created_at)}, as the signer states it` : null],
          ["Note", claim.note],
          ["Signer key", signer.key_id ? h("span", { class: "mono" }, signer.key_id) : null],
          ["Algorithm", signer.alg]
        ]),
        wellFormed && share ? h("div", { class: "actions" },
          ui.link("Verify it", `${VERIFY}#p=${share}`, { primary: true, small: true, id: "verify-it" }),
          ui.copyButton("Copy link to this proof", () => `${location.origin}${location.pathname}#p=${share}`, "copy-link"),
          ui.button("Download", () => ui.download(`${(artifact.name || "artifact").replace(/[^\w.-]+/g, "_")}.proof.json`, JSON.stringify(proof, null, 2) + "\n"), { small: true, id: "download-proof" })) : null,
        ui.note("This page reads. It does not verify. Whether the signature holds and whether a file matches is decided at ", h("a", { href: VERIFY }, "verify.verifrax.net"), ".")
      ], report);
    }

    function fromText(text, origin) {
      try {
        show(Proof.parseProof(text), origin);
      } catch (error) {
        ui.clearResult();
        ui.showError(ui.explain(error));
      }
    }
    async function fromFile(file) {
      if (file.size > 65536) { ui.clearResult(); ui.showError("That is too large to be a proof."); return; }
      fromText(await file.text(), `Opened from ${file.name}`);
    }
    let timer = 0;
    paste.input.addEventListener("input", () => {
      clearTimeout(timer);
      const text = paste.input.value.trim();
      if (!text) { ui.clearResult(); ui.showError(""); return; }
      timer = setTimeout(() => fromText(text, "Pasted"), 250);
    });
    ui.onDrop((files) => fromFile(files[0]));

    /* A proof can arrive in the address, after the #, where it is never sent to any server. */
    const linked = /[#&]p=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (linked) {
      try { show(Proof.decodeShare(linked[1]), "Opened from a link"); } catch (error) { ui.showError(ui.explain(error)); }
    }
  }
});
