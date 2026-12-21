# ClaimGuard engineering guide

Hybrid AI · Web and iOS · [Project overview](README.md) · [Review the evidence](evaluation/heldout)

## Can a model check a hospital claim without seeing patient identifiers?

Keep identifier values on device. Check the model’s slot selection before presenting a reference to staff.

```mermaid
flowchart LR
 A["Local OCR"] --> B["Masked layout"] --> C["Validate or defer"]
```

ClaimGuard masks identifiers so optional cloud inference can choose a slot without seeing the original values. Local code checks the selection and can defer a case for human review.

## Evidence and scope

On synthetic set B, on-device Gemini Nano read 20 of 32 readable references correctly, misread five and deferred seven. All 18 mandatory review cases were held. This is a project snapshot. Use the repository’s Actions history for recent automated checks.

## Reproduce a check

[Configure a Codespace](https://codespaces.new/SandeepMadhavarapu/ClaimGuard-Hackathon) · [Clean runner logs](https://github.com/SandeepMadhavarapu/SandeepMadhavarapu/actions/workflows/reproduce.yml)

From the repository root, use Node 22 and a Bash shell. Codespaces runs the installation line during setup. Check your account quota before starting a workspace.

```sh
node --version
node --experimental-vm-modules --test "evidence-review/*.test.mjs" "tools/*.test.mjs"
```

Tests run without patient data. A device benchmark requires a compatible browser and model.

Use synthetic scans only. Include look-alike characters, conflicting references and cases requiring human review. Report wrong offers separately from deferrals.

## Reviewing a change

Include the original behavior, a minimal example, the expected result and the command output in the pull request. Flag environment-specific checks you could not run. Use only public or synthetic examples and remove credentials from logs.

[Contribution notes](CONTRIBUTING.md) · [Report a security issue](SECURITY.md)
