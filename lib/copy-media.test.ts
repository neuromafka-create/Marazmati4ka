import assert from "node:assert/strict";
import test from "node:test";
import {
  clampMenuPos,
  copyMediaDone,
  copyMediaFail,
  copyMediaLabel,
  isUsableBitmap,
} from "./copy-media.ts";

test("usable bitmap needs positive size", () => {
  assert.equal(isUsableBitmap(1920, 1080), true);
  assert.equal(isUsableBitmap(0, 1080), false);
  assert.equal(isUsableBitmap(10, 0), false);
  assert.equal(isUsableBitmap(-1, 10), false);
});

test("copy labels for picture and video frame", () => {
  assert.equal(copyMediaLabel("image"), "Копировать картинку");
  assert.equal(copyMediaLabel("video"), "Копировать кадр");
  assert.equal(copyMediaDone("image"), "Картинка скопирована");
  assert.equal(copyMediaDone("video"), "Кадр скопирован");
  assert.equal(copyMediaFail("video", "empty"), "Кадр ещё не загрузился");
  assert.equal(copyMediaFail("image", "empty"), "Картинка ещё не загрузилась");
  assert.equal(copyMediaFail("image", "clipboard"), "Не удалось скопировать");
});

test("menu stays inside the viewport", () => {
  assert.deepEqual(clampMenuPos(10, 10, 800, 600, 200, 44), { left: 10, top: 10 });
  assert.deepEqual(clampMenuPos(790, 590, 800, 600, 200, 44), { left: 592, top: 548 });
  assert.deepEqual(clampMenuPos(-20, -20, 800, 600, 200, 44), { left: 8, top: 8 });
});
