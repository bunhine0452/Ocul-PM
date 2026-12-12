/**
 * 「오늘 화면의 이 줄로」 요청 (12-12 #next-exception-key) — ⌘E 가 고른 볼 것이 갈 곳이 오늘 화면 자신일 때(질문의 답 칸 ·
 * 바깥 기다림 · 자동 모드가 막은 것 · 일지 없이 끝난 대화 · 플러그인) 그 줄에 포커스를 둔다. 줄은 예외의 열쇠
 * (`TodayException.key`)로 가리킨다 — 자리 번호는 「다음」 줄 · 접힌 일지 때문에 화면마다 다르다.
 *
 * 화면은 한 번에 하나만 서므로 요청은 끈적하게 남았다가 오늘 화면이 설 때 한 번 회수된다(`createIntentSlot`).
 */
import { createIntentSlot } from "@/lib/createStore";

const slot = createIntentSlot<string>("oculpm:today-row");

/** 오늘 화면으로 옮기기 **직전**에 부른다. */
export function requestTodayRow(key: string): void {
  slot.request(key);
}

/** 오늘 화면이 설 때 한 번 — 와 있던 요청을 가져간다. */
export function consumeTodayRow(): string | null {
  return slot.consume();
}

/** 이미 서 있는 오늘 화면용 구독. */
export function onTodayRow(fn: (key: string) => void): () => void {
  return slot.subscribe(fn);
}

/** 테스트 전용. */
export function resetTodayRow(): void {
  slot.reset();
}
