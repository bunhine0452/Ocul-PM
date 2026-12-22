//! 벡터 타일(Mapbox Vector Tile 2) 읽기 — 지도에 쓰는 만큼만. 글자 · 정수 태그와 모양이면 충분하다.
//!
//! 바깥에서 온 바이트라 무엇이 와도 멈추거나 죽지 않아야 한다: 길이가 모자라면 `None`, 모르는 칸은 건너뛴다.

use std::collections::HashMap;

/// 타일 좌표(왼쪽 위가 0, 아래가 +y).
pub type Cell = (i32, i32);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Shape {
    Point,
    Line,
    Polygon,
}

#[derive(Debug, Clone)]
pub struct Feature {
    pub shape: Shape,
    pub tags: HashMap<String, String>,
    /// 선이면 선마다, 면이면 고리마다 하나.
    pub parts: Vec<Vec<Cell>>,
}

#[derive(Debug, Clone)]
pub struct Layer {
    pub name: String,
    pub extent: f64,
    pub features: Vec<Feature>,
}

/// 한 타일에서 읽는 점의 상한 — 실제 도심 타일이 10만 남짓이다.
const MAX_POINTS: usize = 2_000_000;

struct Reader<'a> {
    buf: &'a [u8],
}

enum Field<'a> {
    Number(u64),
    Bytes(&'a [u8]),
    Skip,
}

impl<'a> Reader<'a> {
    fn varint(&mut self) -> Option<u64> {
        let mut out = 0_u64;
        for shift in (0..64).step_by(7) {
            let (&byte, rest) = self.buf.split_first()?;
            self.buf = rest;
            out |= u64::from(byte & 0x7f) << shift;
            if byte < 0x80 {
                return Some(out);
            }
        }
        None
    }

    fn take(&mut self, n: usize) -> Option<&'a [u8]> {
        if n > self.buf.len() {
            return None;
        }
        let (head, rest) = self.buf.split_at(n);
        self.buf = rest;
        Some(head)
    }

    /// 다음 칸 — 끝이면 `Ok(None)`, 깨졌으면 `Err`.
    fn field(&mut self) -> Result<Option<(u64, Field<'a>)>, ()> {
        if self.buf.is_empty() {
            return Ok(None);
        }
        let key = self.varint().ok_or(())?;
        let value = match key & 7 {
            0 => Field::Number(self.varint().ok_or(())?),
            1 => {
                self.take(8).ok_or(())?;
                Field::Skip
            }
            2 => {
                let len = usize::try_from(self.varint().ok_or(())?).map_err(|_| ())?;
                Field::Bytes(self.take(len).ok_or(())?)
            }
            5 => {
                self.take(4).ok_or(())?;
                Field::Skip
            }
            _ => return Err(()),
        };
        Ok(Some((key >> 3, value)))
    }
}

fn each<'a>(buf: &'a [u8], mut f: impl FnMut(u64, Field<'a>)) -> Option<()> {
    let mut r = Reader { buf };
    while let Some((n, v)) = r.field().ok()? {
        f(n, v);
    }
    Some(())
}

fn packed(buf: &[u8]) -> Option<Vec<u32>> {
    let mut r = Reader { buf };
    let mut out = Vec::new();
    while !r.buf.is_empty() {
        out.push(r.varint()? as u32);
    }
    Some(out)
}

fn text(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes).into_owned()
}

fn value(buf: &[u8]) -> Option<String> {
    let mut out = None;
    each(buf, |n, v| match (n, v) {
        (1, Field::Bytes(b)) => out = Some(text(b)),
        (4 | 5, Field::Number(v)) => out = Some(v.to_string()),
        (7, Field::Number(v)) => out = Some((v != 0).to_string()),
        _ => {}
    })?;
    // 실수 태그는 쓰지 않는다 — 자리만 지킨다(번호로 가리키므로 빠지면 밀린다).
    Some(out.unwrap_or_default())
}

fn parts_of(cmds: &[u32], left: &mut usize) -> Option<Vec<Vec<Cell>>> {
    let zigzag = |n: u32| ((n >> 1) as i32) ^ -((n & 1) as i32);
    let mut parts: Vec<Vec<Cell>> = Vec::new();
    let mut cur: Vec<Cell> = Vec::new();
    let (mut x, mut y) = (0_i32, 0_i32);
    let mut it = cmds.iter();
    while let Some(&cmd) = it.next() {
        let (id, count) = (cmd & 7, cmd >> 3);
        if id == 7 {
            continue; // 고리 닫기 — 고리는 늘 닫힌 것으로 다룬다.
        }
        for _ in 0..count {
            *left = left.checked_sub(1)?;
            x = x.checked_add(zigzag(*it.next()?))?;
            y = y.checked_add(zigzag(*it.next()?))?;
            if id == 1 && !cur.is_empty() {
                parts.push(std::mem::take(&mut cur));
            }
            cur.push((x, y));
        }
    }
    if !cur.is_empty() {
        parts.push(cur);
    }
    Some(parts)
}

/// 타일 하나를 푼다. `want` 에 없는 층은 읽지 않는다.
pub fn read(tile: &[u8], want: &[&str]) -> Option<Vec<Layer>> {
    let mut left = MAX_POINTS;
    let mut raw: Vec<&[u8]> = Vec::new();
    each(tile, |n, v| {
        if let (3, Field::Bytes(b)) = (n, v) {
            raw.push(b);
        }
    })?;
    let mut layers = Vec::new();
    for buf in raw {
        let (mut name, mut extent) = (String::new(), 4096.0);
        let (mut keys, mut values, mut features) = (Vec::new(), Vec::new(), Vec::new());
        each(buf, |n, v| match (n, v) {
            (1, Field::Bytes(b)) => name = text(b),
            (2, Field::Bytes(b)) => features.push(b),
            (3, Field::Bytes(b)) => keys.push(text(b)),
            (4, Field::Bytes(b)) => values.push(b),
            (5, Field::Number(v)) if v > 0 => extent = v as f64,
            _ => {}
        })?;
        if !want.contains(&name.as_str()) {
            continue;
        }
        let values: Vec<String> = values.into_iter().map(value).collect::<Option<_>>()?;
        let mut out = Vec::with_capacity(features.len());
        for f in features {
            let (mut tags, mut kind, mut geometry): (&[u8], u64, &[u8]) = (&[], 0, &[]);
            each(f, |n, v| match (n, v) {
                (2, Field::Bytes(b)) => tags = b,
                (3, Field::Number(v)) => kind = v,
                (4, Field::Bytes(b)) => geometry = b,
                _ => {}
            })?;
            let shape = match kind {
                1 => Shape::Point,
                2 => Shape::Line,
                3 => Shape::Polygon,
                _ => continue,
            };
            let tags = packed(tags)?
                .as_chunks::<2>()
                .0
                .iter()
                .filter_map(|p| {
                    Some((
                        keys.get(p[0] as usize)?.clone(),
                        values.get(p[1] as usize)?.clone(),
                    ))
                })
                .collect();
            out.push(Feature {
                shape,
                tags,
                parts: parts_of(&packed(geometry)?, &mut left)?,
            });
        }
        layers.push(Layer {
            name,
            extent,
            features: out,
        });
    }
    Some(layers)
}
