"""TDD test suite for scripts/generate-villages.py."""
from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest

# Load the generator (dash-named module) via importlib
REPO_ROOT = Path(__file__).resolve().parent.parent
GENERATOR_PATH = REPO_ROOT / "generators" / "generate-villages.py"
MAPPING_PATH = REPO_ROOT / "data" / "skill-key-mapping.json"
FIXTURE_PATH = REPO_ROOT / "tests" / "fixtures" / "synthetic_village.yaml"

if not GENERATOR_PATH.exists():
    raise FileNotFoundError(f"Generator not found at {GENERATOR_PATH}")

spec = importlib.util.spec_from_file_location("generate_villages", GENERATOR_PATH)
generate_villages = importlib.util.module_from_spec(spec)
sys.modules["generate_villages"] = generate_villages
spec.loader.exec_module(generate_villages)


def test_generate_one_basic_shape():
    data = generate_villages.generate_one(FIXTURE_PATH, MAPPING_PATH)
    assert data["name"] == "Test Village"
    assert data["type"] == "feat"
    assert data["system"]["subType"] == "trait"
    assert len(data["_id"]) == 16


def test_class_skills_translated_to_pf1e_keys():
    data = generate_villages.generate_one(FIXTURE_PATH, MAPPING_PATH)
    # fixture uses acrobatics + knowledge-history
    assert data["system"]["classSkills"] == ["acrobatics", "knowledge.history"]


def test_unknown_skill_slug_raises():
    bad_yaml = FIXTURE_PATH.parent / "synthetic_village_bad.yaml"
    bad_yaml.write_text(
        "name: Bad\nslug: bad\nminor_benefit:\n  kind: hp\n  value: 1\n"
        "class_skills:\n  - not-a-real-skill\ntags: []\n"
    )
    try:
        with pytest.raises(ValueError, match="not-a-real-skill"):
            generate_villages.generate_one(bad_yaml, MAPPING_PATH)
    finally:
        bad_yaml.unlink()


def _make_fixture(tmp_path: Path, kind: str, value: int = 1) -> Path:
    fp = tmp_path / "v.yaml"
    fp.write_text(
        f"name: V\nslug: v\nminor_benefit:\n  kind: {kind}\n  value: {value}\n"
        f"class_skills: []\ntags: []\n"
    )
    return fp


def test_minor_benefit_hp(tmp_path):
    fp = _make_fixture(tmp_path, "hp", 2)
    data = generate_villages.generate_one(fp, MAPPING_PATH)
    changes = data["system"]["changes"]
    assert any(c["target"] == "mhp" and c["formula"] == "2" and c["operator"] == "add" for c in changes.values())


def test_minor_benefit_init(tmp_path):
    fp = _make_fixture(tmp_path, "init", 1)
    data = generate_villages.generate_one(fp, MAPPING_PATH)
    assert any(c["target"] == "init" and c["formula"] == "1" for c in data["system"]["changes"].values())


def test_minor_benefit_damage(tmp_path):
    fp = _make_fixture(tmp_path, "damage", 1)
    data = generate_villages.generate_one(fp, MAPPING_PATH)
    assert any(c["target"] == "damage" and c["formula"] == "1" for c in data["system"]["changes"].values())


def test_minor_benefit_starting_boat(tmp_path):
    fp = _make_fixture(tmp_path, "starting_boat", 1)
    data = generate_villages.generate_one(fp, MAPPING_PATH)
    assert data["system"]["changes"] == {}
    assert "starting boat" in data["system"]["description"]["value"].lower()
    mapper = generate_villages.SkillKeyMapper(MAPPING_PATH)
    assert mapper.translate("athletics") == "athletics"


@pytest.mark.parametrize("kind,target", [("will", "will"), ("fort", "fort"), ("ref", "ref")])
def test_minor_benefit_saves(tmp_path, kind, target):
    fp = _make_fixture(tmp_path, kind, 1)
    data = generate_villages.generate_one(fp, MAPPING_PATH)
    assert any(c["target"] == target and c["formula"] == "1" for c in data["system"]["changes"].values())


def test_minor_benefit_action_point(tmp_path):
    fp = _make_fixture(tmp_path, "action_point", 1)
    data = generate_villages.generate_one(fp, MAPPING_PATH)
    flags = data["system"].get("flags", {}).get("dictionary", {})
    assert flags.get("actionPoints") == 1


def test_minor_benefit_reputation(tmp_path):
    fp = _make_fixture(tmp_path, "reputation", 1)
    data = generate_villages.generate_one(fp, MAPPING_PATH)
    flags = data["system"].get("flags", {}).get("dictionary", {})
    assert flags.get("reputation") == 1


def test_minor_benefit_point_build_doc_only(tmp_path):
    fp = _make_fixture(tmp_path, "point_build", 2)
    data = generate_villages.generate_one(fp, MAPPING_PATH)
    # No mechanical change for point_build
    assert data["system"]["changes"] == {}
    # But description should mention the +2 point-buy
    desc = data["system"].get("description", {}).get("value", "")
    assert "+2" in desc and ("point" in desc.lower() or "build" in desc.lower())


def test_deterministic_uuid():
    a = generate_villages.generate_one(FIXTURE_PATH, MAPPING_PATH)
    b = generate_villages.generate_one(FIXTURE_PATH, MAPPING_PATH)
    assert a["_id"] == b["_id"]
    # Specifically: md5("test-village")[:16]
    import hashlib as h
    expected = h.md5(b"test-village").hexdigest()[:16]
    assert a["_id"] == expected


def test_generate_and_write(tmp_path):
    out_path = generate_villages.generate_and_write(FIXTURE_PATH, MAPPING_PATH, tmp_path)
    assert out_path.exists()
    assert out_path.suffix == ".json"
    assert "Test Village" in out_path.name
    import json
    loaded = json.loads(out_path.read_text())
    assert loaded["name"] == "Test Village"


def test_parse_args_defaults():
    args = generate_villages.parse_args([])
    assert args.dry_run is False
    assert args.vault_path == generate_villages.DEFAULT_VAULT_PATH


def test_parse_args_dry_run():
    args = generate_villages.parse_args(["--dry-run"])
    assert args.dry_run is True


def test_has_foundry_leveldb_key():
    # Foundry CLI silently drops entries missing _key during pack compilation.
    # Must be "!items!<_id>" for items to land in LevelDB.
    data = generate_villages.generate_one(FIXTURE_PATH, MAPPING_PATH)
    assert data["_key"] == f"!items!{data['_id']}"


def test_legacy_village_img_canonicalised(tmp_path):
    """The stray assets/villages/ dir is rewritten onto the bundled theme tree."""
    fp = tmp_path / "v.yaml"
    fp.write_text(
        "name: V\nslug: v\nimg: modules/naruto-d20-kaihou/assets/villages/crab.svg\n"
        "minor_benefit:\n  kind: hp\n  value: 1\nclass_skills: []\ntags: []\n"
    )
    data = generate_villages.generate_one(fp, MAPPING_PATH)
    assert data["img"] == "modules/naruto-d20-kaihou/assets/theme/icons/villages/crab.svg"


def test_nonlegacy_img_passed_through(tmp_path):
    """Any img that isn't the legacy stray path is preserved verbatim."""
    fp = tmp_path / "v.yaml"
    fp.write_text(
        "name: V\nslug: v\nimg: icons/svg/book.svg\n"
        "minor_benefit:\n  kind: hp\n  value: 1\nclass_skills: []\ntags: []\n"
    )
    data = generate_villages.generate_one(fp, MAPPING_PATH)
    assert data["img"] == "icons/svg/book.svg"


def test_img_absent_when_not_set(tmp_path):
    fp = tmp_path / "v.yaml"
    fp.write_text(
        "name: V\nslug: v\nminor_benefit:\n  kind: hp\n  value: 1\n"
        "class_skills: []\ntags: []\n"
    )
    data = generate_villages.generate_one(fp, MAPPING_PATH)
    assert "img" not in data
