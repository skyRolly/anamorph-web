import assert from 'node:assert/strict'
import test from 'node:test'
import { describeWidth, example, project } from '../src/study.ts'

test('channel orientation is Mid up, L left and R right', () => {
  assert.deepEqual(project(1, 0, 100), [-Math.SQRT1_2, -Math.SQRT1_2])
  assert.deepEqual(project(0, 1, 100), [Math.SQRT1_2, -Math.SQRT1_2])
  assert.equal(project(-1, 1, 100)[0], Math.SQRT2)
})

test('only Side scales and true mono stays mono at every Width', () => {
  for (const [l, r] of [[0, 0], [1, 1], [0.35, 0.4], [-1, 0.05], [0.9, -0.9]]) {
    const [x, y] = project(l, r, 100)
    for (const w of [0, 1, 32, 99, 100, 101, 175, 200]) {
      const [newX, newY] = project(l, r, w)
      assert.equal(newY, y)
      assert.ok(Math.abs(newX - x * w / 100) < 1e-12)
      if (w === 0 || l === r) assert.ok(newX === 0)
    }
    assert.deepEqual(project(l, r, 250), project(l, r, 200))
    assert.deepEqual(project(l, r, -25), project(l, r, 0))
  }
})

test('the stereo example repeats exactly and double Side fits a portrait plot', () => {
  const points = example()
  assert.deepEqual(points, example())
  const side = points.map(([x]) => Math.abs(x))
  const mid = points.map(([, y]) => Math.abs(y))
  assert.ok(Math.max(...side) > 0.5)
  assert.ok(Math.max(...mid) > 0.7 && Math.max(...mid) < 0.85)
  assert.ok(Math.max(...side) * 2 * 0.398 < 0.485)
  assert.ok(points.every(([x, y]) => Math.hypot(x, y) < 1.03))
})

test('keyboard feedback distinguishes the endpoints and neutral position', () => {
  assert.match(describeWidth(0), /vertical line/)
  assert.match(describeWidth(100), /original stereo width/)
  assert.match(describeWidth(200), /double/)
  assert.match(describeWidth(55), /55%, narrower/)
  assert.match(describeWidth(166), /166%, wider/)
})
