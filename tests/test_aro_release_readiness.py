"""Offline regression tests for OLYQA release integrity checks."""
import unittest

from scripts.ci.aro_release_readiness import audit_release, audit_repository


class ReleaseReadinessTests(unittest.TestCase):
    def test_real_beta1_asset_is_rejected(self):
        errors = audit_release("v1.0.0-beta.1", [
            "Aro-0.0.0-x64-setup.exe", "Aro-0.0.0-x64-setup.exe.blockmap", "latest.yml"
        ])
        self.assertTrue(any("version" in message for message in errors))
        self.assertTrue(any("stable-channel" in message for message in errors))

    def test_valid_beta_version_is_accepted_without_stable_feed(self):
        self.assertEqual([], audit_release("v1.0.0-beta.2", [
            "Aro-1.0.0-beta.2-x64-setup.exe", "Aro-1.0.0-beta.2-x64-setup.exe.blockmap", "beta.yml"
        ]))

    def test_valid_msix_release(self):
        self.assertEqual([], audit_release("v1.0.1", [
            "AroBundled-1.0.1-win-x64.msix", "AroBundled-1.0.1-win.msixbundle"
        ]))

    def test_stable_olyqa_installer_is_accepted(self):
        self.assertEqual([], audit_release("v1.0.0", [
            "OLYQA-1.0.0-x64-setup.exe", "OLYQA-1.0.0-x64-setup.exe.blockmap", "latest.yml"
        ]))

    def test_version_suffix_cannot_match_longer_version(self):
        self.assertTrue(audit_release("v1.0.0-beta.2", ["Aro-1.0.0-beta.20-x64-setup.exe"]))

    def test_wrong_brand_and_missing_installer_are_rejected(self):
        self.assertTrue(audit_release("v1.2.3", ["Hermes-1.2.3-x64-setup.exe"]))
        self.assertTrue(audit_release("v1.2.3", ["latest.yml"]))

    def test_tag_grammar(self):
        self.assertTrue(audit_release("v1.0.0+canary.today", ["Aro-1.0.0-x64-setup.exe"]))

    def test_repository_identity(self):
        self.assertEqual([], audit_repository())


if __name__ == "__main__":
    unittest.main()
