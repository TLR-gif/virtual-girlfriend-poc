# Perchance remote development proof of concept

**Only test/codespaces-perchance; never merge into main for this proof.**
Use only the generator https://perchance.org/virtual-girlfriend-remote-test#edit.

## Cost and security
- Confirm personal GitHub Free usage is available and the Codespaces account budget remains USD 0 with usage blocking. Use a 2-core machine; stop it immediately after testing. No payment method changes or paid add-ons.
- Do not expose port 6080 publicly. Check that the forwarded web desktop is Private (GitHub authentication required); do not forward VNC port 5901 or debugging ports. The desktop-lite default VNC password is not a security boundary: before entering account credentials verify private access and restrict desktop access to the authorized user. Do not share desktop URLs.
- Never commit browser profiles, cookies, passwords, tokens or .perchance link data. The test workspace is outside the cloned repository.

## Steps
1. Create a 2-core Codespace from this branch, using the included dev container. Check the build log and verify `node --version` and `google-chrome --version`.
2. From the Codespace Ports tab open the PRIVATE forwarded 6080 web desktop. The desktop-lite default VNC password is documented upstream. Use the private GitHub tunnel only.
3. In the Codespace terminal run `bash .devcontainer/open-perchance-test.sh`. Chrome opens within the remote desktop, with an isolated profile. No sandbox-disabling flags. If Chrome cannot start, stop and inspect logs rather than disable its security controls.
4. Sign in to Perchance manually inside that Chrome session. If authentication fails, stop and record the precise error; no production pages or attempts to bypass verification.
5. On the test generator, click Connect your agent > Choose folder. Select /workspaces/.vg-perchance-poc/link. Perchance creates a generator subfolder if needed. Locate its .perchance/call.mjs and run `node .perchance/call.mjs status` from the generated project folder. Use the exact instructions emitted by Perchance.
6. Verify read/edit/preview only on the test generator, then manually save if authorized. Re-open the test generator to verify persistence. Do not commit any credentials or generated connection metadata.
7. Stop the codespace when finished; even stopped storage counts toward quota. Preserve approved source changes only on the test branch. On restart reopen Chrome and check session and link permissions.

## Scope
This config installs Node and Chrome in the remote container only. It does not expose a remote MCP endpoint or grant ChatGPT's GitHub connector terminal access. An agent operating inside the Codespace or a separately approved integration would still be needed for autonomous local-folder RPC. No automatic deployment or production edits.
