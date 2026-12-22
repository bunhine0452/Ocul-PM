//! 실제 지도의 모양을 다듬는 셈 — 솎기 · 넓이 · 빈 땅 찾기. 전부 순수 함수다.
//!
//! 좌표는 고른 곳을 (0, 0) 으로 한 미터이고, 화면처럼 **아래가 +y** 다.

pub type Pt = (f64, f64);

pub fn dist(a: Pt, b: Pt) -> f64 {
    (a.0 - b.0).hypot(a.1 - b.1)
}

fn dist_to_segment(p: Pt, a: Pt, b: Pt) -> f64 {
    let (dx, dy) = (b.0 - a.0, b.1 - a.1);
    let len2 = dx * dx + dy * dy;
    let t = if len2 == 0.0 {
        0.0
    } else {
        (((p.0 - a.0) * dx + (p.1 - a.1) * dy) / len2).clamp(0.0, 1.0)
    };
    (p.0 - a.0 - t * dx).hypot(p.1 - a.1 - t * dy)
}

/// 모양을 `eps` 미터 안에서 지키며 점을 솎는다 (더글러스-포이커).
pub fn simplify(pts: &[Pt], eps: f64) -> Vec<Pt> {
    if pts.len() < 3 {
        return pts.to_vec();
    }
    let mut keep = vec![false; pts.len()];
    keep[0] = true;
    keep[pts.len() - 1] = true;
    let mut stack = vec![(0, pts.len() - 1)];
    while let Some((from, to)) = stack.pop() {
        let far = (from + 1..to)
            .map(|i| (i, dist_to_segment(pts[i], pts[from], pts[to])))
            .max_by(|a, b| a.1.total_cmp(&b.1));
        if let Some((i, d)) = far {
            if d > eps {
                keep[i] = true;
                stack.push((from, i));
                stack.push((i, to));
            }
        }
    }
    pts.iter()
        .zip(keep)
        .filter_map(|(p, k)| k.then_some(*p))
        .collect()
}

/// 닫힌 고리를 솎는다 — 시작점에서 가장 먼 점으로 둘로 갈라 솎아 한쪽이 무너지지 않게.
pub fn simplify_ring(ring: &[Pt], eps: f64) -> Vec<Pt> {
    if ring.len() < 5 {
        return ring.to_vec();
    }
    let far = (1..ring.len())
        .max_by(|&a, &b| dist(ring[0], ring[a]).total_cmp(&dist(ring[0], ring[b])))
        .unwrap_or(1);
    let mut first = simplify(&ring[..=far], eps);
    let mut back: Vec<Pt> = ring[far..].to_vec();
    back.push(ring[0]);
    let second = simplify(&back, eps);
    first.extend_from_slice(&second[1..second.len() - 1]);
    first
}

/// 부호 있는 넓이 — 화면 좌표에서 시계 방향(타일의 바깥 고리)이면 양수.
pub fn signed_area(ring: &[Pt]) -> f64 {
    let n = ring.len();
    (0..n)
        .map(|i| {
            let (a, b) = (ring[i], ring[(i + 1) % n]);
            a.0 * b.1 - b.0 * a.1
        })
        .sum::<f64>()
        / 2.0
}

pub fn middle(ring: &[Pt]) -> Pt {
    let n = ring.len().max(1) as f64;
    let (x, y) = ring.iter().fold((0.0, 0.0), |s, p| (s.0 + p.0, s.1 + p.1));
    (x / n, y / n)
}

/// 무엇이 이미 서 있는 자리의 격자 — 빈 땅에 집을 지을 때 겹치지 않게 본다.
pub struct Ground {
    half: f64,
    side: usize,
    taken: Vec<bool>,
}

/// 격자 한 칸(m).
const CELL: f64 = 2.0;

impl Ground {
    /// 한가운데가 (0, 0) 이고 한 변이 `2 * half` 인 정사각형 땅.
    pub fn new(half: f64) -> Self {
        let side = (2.0 * half / CELL).ceil() as usize;
        Self {
            half,
            side,
            taken: vec![false; side * side],
        }
    }

    fn cell(&self, p: Pt) -> Option<usize> {
        let (x, y) = ((p.0 + self.half) / CELL, (p.1 + self.half) / CELL);
        if x < 0.0 || y < 0.0 {
            return None;
        }
        let (x, y) = (x as usize, y as usize);
        (x < self.side && y < self.side).then(|| y * self.side + x)
    }

    pub fn take_disc(&mut self, p: Pt, r: f64) {
        let n = (r / CELL).ceil() as i32;
        for dy in -n..=n {
            for dx in -n..=n {
                let q = (p.0 + f64::from(dx) * CELL, p.1 + f64::from(dy) * CELL);
                if dist(p, q) <= r {
                    if let Some(i) = self.cell(q) {
                        self.taken[i] = true;
                    }
                }
            }
        }
    }

    pub fn take_line(&mut self, line: &[Pt], r: f64) {
        for pair in line.windows(2) {
            let steps = (dist(pair[0], pair[1]) / CELL).ceil().clamp(1.0, 20_000.0) as usize;
            for s in 0..=steps {
                let t = s as f64 / steps as f64;
                let at = (
                    pair[0].0 + (pair[1].0 - pair[0].0) * t,
                    pair[0].1 + (pair[1].1 - pair[0].1) * t,
                );
                self.take_disc(at, r);
            }
        }
    }

    /// 고리 여럿의 안(짝홀)을 한 줄씩 칠한다.
    pub fn take_area(&mut self, rings: &[Vec<Pt>]) {
        let ys = rings.iter().flatten().map(|p| p.1);
        let (low, high) = ys.fold((f64::MAX, f64::MIN), |(l, h), y| (l.min(y), h.max(y)));
        let row_of = |y: f64| ((y + self.half) / CELL).clamp(0.0, self.side as f64) as usize;
        for row in row_of(low)..row_of(high + CELL) {
            let y = (row as f64 + 0.5) * CELL - self.half;
            let mut cuts: Vec<f64> = rings
                .iter()
                .flat_map(|ring| {
                    (0..ring.len()).filter_map(move |i| {
                        let (a, b) = (ring[i], ring[(i + 1) % ring.len()]);
                        ((a.1 <= y) != (b.1 <= y))
                            .then(|| a.0 + (y - a.1) * (b.0 - a.0) / (b.1 - a.1))
                    })
                })
                .collect();
            cuts.sort_by(f64::total_cmp);
            for span in cuts.as_chunks::<2>().0 {
                let col = |x: f64| ((x + self.half) / CELL).clamp(0.0, self.side as f64) as usize;
                for i in col(span[0])..col(span[1]) {
                    self.taken[row * self.side + i] = true;
                }
            }
        }
    }

    /// 이 고리 안이 전부 비었으면 차지하고 `true`.
    pub fn build(&mut self, ring: &[Pt]) -> bool {
        let steps = 5;
        let (a, b, d) = (ring[0], ring[1], ring[3]);
        let mut cells = Vec::new();
        for i in 0..=steps {
            for j in 0..=steps {
                let (s, t) = (
                    f64::from(i) / f64::from(steps),
                    f64::from(j) / f64::from(steps),
                );
                let p = (
                    a.0 + (b.0 - a.0) * s + (d.0 - a.0) * t,
                    a.1 + (b.1 - a.1) * s + (d.1 - a.1) * t,
                );
                match self.cell(p) {
                    Some(c) if !self.taken[c] => cells.push(c),
                    _ => return false,
                }
            }
        }
        for c in cells {
            self.taken[c] = true;
        }
        true
    }
}

/// 길가의 빈 땅에 네모난 집터를 놓는다 — 지도에 건물이 덜 그려진 동네에서 파일이 들어갈 자리를 만든다.
/// 길마다 양옆으로 한 채씩, 가운데에서 가까운 길부터 `want` 채까지.
pub fn lots_along(
    roads: &[Vec<Pt>],
    ground: &mut Ground,
    setback: f64,
    want: usize,
) -> Vec<Vec<Pt>> {
    const STEP: f64 = 17.0;
    let mut spots: Vec<(f64, Pt, Pt)> = Vec::new();
    for road in roads {
        for pair in road.windows(2) {
            let len = dist(pair[0], pair[1]);
            if len < 6.0 {
                continue;
            }
            let dir = ((pair[1].0 - pair[0].0) / len, (pair[1].1 - pair[0].1) / len);
            for s in 0..(len / STEP).ceil().min(2_000.0) as usize {
                let at = (s as f64 + 0.5) * STEP;
                if at > len {
                    break;
                }
                let p = (pair[0].0 + dir.0 * at, pair[0].1 + dir.1 * at);
                spots.push((dist(p, (0.0, 0.0)), p, dir));
            }
        }
    }
    spots.sort_by(|a, b| {
        (a.0.total_cmp(&b.0))
            .then_with(|| a.1 .0.total_cmp(&b.1 .0))
            .then_with(|| a.1 .1.total_cmp(&b.1 .1))
    });
    let mut lots = Vec::new();
    // 첫 바퀴는 길가 한 줄, 다음 바퀴는 그 뒷줄 — 그래도 모자라면 셋째 줄까지.
    for row in 0..3 {
        for (_, p, dir) in &spots {
            for side in [1.0, -1.0] {
                if lots.len() >= want {
                    return lots;
                }
                let n = (-dir.1 * side, dir.0 * side);
                // 크기를 자리마다 조금씩 달리한다 — 똑같은 네모가 줄지으면 실제 동네처럼 보이지 않는다.
                let mix = ((p.0 * 7.3 + p.1 * 3.1 + side).sin() + 1.0) / 2.0;
                let (w, d) = (9.0 + 5.0 * mix, 8.0 + 5.0 * (1.0 - mix));
                let near = setback + f64::from(row) * 16.0;
                let corner = |along: f64, out: f64| {
                    (
                        p.0 + dir.0 * along + n.0 * out,
                        p.1 + dir.1 * along + n.1 * out,
                    )
                };
                let lot = vec![
                    corner(-w / 2.0, near),
                    corner(w / 2.0, near),
                    corner(w / 2.0, near + d),
                    corner(-w / 2.0, near + d),
                ];
                if ground.build(&lot) {
                    lots.push(lot);
                }
            }
        }
    }
    lots
}

#[cfg(test)]
#[path = "shape_tests.rs"]
mod tests;
