//! 검증 약화 사례표 (`weakened_cases.json`) — PR 영수증(`extension/src/model/weakened.spec.ts`)이 같은 표를
//! 읽는다. 앱의 오늘 화면과 PR 댓글이 같은 diff 에서 다른 수를 말하지 않게 하는 계약이다.

use super::weakened::{is_test_path, scan, WeakenedFile};

fn table() -> serde_json::Value {
    serde_json::from_str(include_str!("weakened_cases.json")).expect("weakened_cases.json")
}

#[test]
fn weakened_cases() {
    for c in table()["cases"].as_array().unwrap() {
        let name = c["name"].as_str().unwrap();
        let want: Vec<WeakenedFile> = serde_json::from_value(c["files"].clone()).unwrap();
        assert_eq!(scan(c["patch"].as_str().unwrap()), want, "{name}");
    }
}

#[test]
fn test_path_rule() {
    for c in table()["test_path"].as_array().unwrap() {
        let path = c["path"].as_str().unwrap();
        assert_eq!(is_test_path(path), c["test"].as_bool().unwrap(), "{path}");
    }
}
