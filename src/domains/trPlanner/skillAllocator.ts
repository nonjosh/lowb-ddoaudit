/**
 * Reusable exact integer skill-point allocation kernel over an arbitrary number of levels `L`.
 * Encapsulates the mutable allocation matrix (`x`, `rem`, `cumHalf`), same-gain BFS augmenting
 * paths (`freePointAt`), 1-step class-to-cross-class downgrade swaps (`addSinglePointViaDowngrade`),
 * and atomic snapshot/restore for speculative moves.
 */
export interface SkillAllocationSnapshot {
  x: number[][]
  rem: number[]
  cumHalf: number[][]
}

export class SkillAllocationEngine {
  readonly numLevels: number
  readonly numSkills: number
  readonly rem: number[]
  readonly gain: number[][]
  readonly capHalf: number[][]
  readonly floorHalf: number[][]
  readonly x: number[][]
  readonly cumHalf: number[][]

  constructor(params: {
    numLevels: number
    numSkills: number
    pts: number[]
    gain: number[][]
    capHalf: number[][]
    floorHalf?: number[][]
    initHalf?: number[]
  }) {
    this.numLevels = params.numLevels
    this.numSkills = params.numSkills
    this.rem = params.pts.slice()
    this.gain = params.gain
    this.capHalf = params.capHalf
    this.floorHalf =
      params.floorHalf ??
      Array.from({ length: params.numLevels }, () => new Array<number>(params.numSkills).fill(0))
    this.x = Array.from({ length: params.numLevels }, () => new Array<number>(params.numSkills).fill(0))
    const init = params.initHalf ?? new Array<number>(params.numSkills).fill(0)
    this.cumHalf = Array.from({ length: params.numLevels }, () => init.slice())
  }

  snapshot(): SkillAllocationSnapshot {
    return {
      x: this.x.map((row) => row.slice()),
      rem: this.rem.slice(),
      cumHalf: this.cumHalf.map((row) => row.slice()),
    }
  }

  restore(snap: SkillAllocationSnapshot): void {
    for (let t = 0; t < this.numLevels; t++) {
      for (let k = 0; k < this.numSkills; k++) {
        this.x[t][k] = snap.x[t][k]
        this.cumHalf[t][k] = snap.cumHalf[t][k]
      }
      this.rem[t] = snap.rem[t]
    }
  }

  applyDelta(lv: number, s: number, deltaPts: number): void {
    const dg = this.gain[lv][s] * deltaPts
    this.x[lv][s] += deltaPts
    this.rem[lv] -= deltaPts
    for (let t = lv; t < this.numLevels; t++) {
      this.cumHalf[t][s] += dg
    }
  }

  canAddAt(s: number, lv: number): boolean {
    const g = this.gain[lv][s]
    if (g === 0) return false
    for (let t = lv; t < this.numLevels; t++) {
      if (this.cumHalf[t][s] + g > this.capHalf[t][s]) return false
    }
    return true
  }

  canRemoveAt(s: number, lv: number): boolean {
    if (this.x[lv][s] <= 0) return false
    const g = this.gain[lv][s]
    for (let t = lv; t < this.numLevels; t++) {
      if (this.cumHalf[t][s] - g < this.floorHalf[t][s]) return false
    }
    return true
  }

  canMoveSameGain(s: number, fromLv: number, toLv: number): boolean {
    if (fromLv === toLv || this.x[fromLv][s] <= 0) return false
    const g = this.gain[fromLv][s]
    if (g === 0 || this.gain[toLv][s] !== g) return false
    if (toLv < fromLv) {
      for (let t = toLv; t < fromLv; t++) {
        if (this.cumHalf[t][s] + g > this.capHalf[t][s]) return false
      }
      return true
    }
    for (let t = fromLv; t < toLv; t++) {
      if (this.cumHalf[t][s] - g < this.floorHalf[t][s]) return false
    }
    return true
  }

  freePointAt(targetLv: number, targetSkill: number, maxSkillIdx: number, forbiddenLv = -1): boolean {
    if (this.rem[targetLv] > 0) return true
    const L = this.numLevels
    const visited = new Uint8Array(L)
    const parentLv = new Int8Array(L).fill(-1)
    const parentSkill = new Int8Array(L).fill(-1)
    const queue: number[] = [targetLv]
    visited[targetLv] = 1
    if (forbiddenLv >= 0 && forbiddenLv !== targetLv) {
      visited[forbiddenLv] = 1
    }

    let foundLv = -1
    let head = 0
    while (head < queue.length) {
      const u = queue[head++]
      for (let s = 0; s <= maxSkillIdx; s++) {
        if (this.x[u][s] <= 0) continue
        for (let v = 0; v < L; v++) {
          if (visited[v] || !this.canMoveSameGain(s, u, v)) continue
          visited[v] = 1
          parentLv[v] = u
          parentSkill[v] = s
          if (this.rem[v] > 0) {
            foundLv = v
            break
          }
          queue.push(v)
        }
        if (foundLv !== -1) break
      }
      if (foundLv !== -1) break
    }

    if (foundLv === -1) return false

    // Apply the full path, then validate final cumHalf bounds and targetSkill addability.
    const moves: Array<[number, number, number]> = []
    const touchedSkills = new Set<number>()
    let cur = foundLv
    while (cur !== targetLv) {
      const prev = parentLv[cur]
      const s = parentSkill[cur]
      this.applyDelta(prev, s, -1)
      this.applyDelta(cur, s, 1)
      moves.push([prev, cur, s])
      touchedSkills.add(s)
      cur = prev
    }

    let valid = this.canAddAt(targetSkill, targetLv)
    if (valid) {
      const netDelta = new Int16Array(L)
      for (const k of touchedSkills) {
        netDelta.fill(0)
        for (const [prev, next, s] of moves) {
          if (s !== k) continue
          const g = this.gain[prev][s]
          if (next < prev) {
            for (let t = next; t < prev; t++) netDelta[t] += g
          } else {
            for (let t = prev; t < next; t++) netDelta[t] -= g
          }
        }
        for (let t = 0; t < L; t++) {
          if (netDelta[t] > 0 && this.cumHalf[t][k] > this.capHalf[t][k]) {
            valid = false
            break
          }
          if (netDelta[t] < 0 && this.cumHalf[t][k] < this.floorHalf[t][k]) {
            valid = false
            break
          }
        }
        if (!valid) break
      }
    }

    if (valid) return true

    // Undo applied moves in O(k)
    for (let i = moves.length - 1; i >= 0; i--) {
      const [prev, next, s] = moves[i]
      this.applyDelta(next, s, -1)
      this.applyDelta(prev, s, 1)
    }
    return false
  }

  addSinglePoint(
    s: number,
    desiredGain: 1 | 2,
    maxSkillIdx: number,
    levelOrder: number[],
    forbiddenLv = -1,
  ): number {
    for (const lv of levelOrder) {
      if (lv === forbiddenLv || this.gain[lv][s] !== desiredGain) continue
      if (this.rem[lv] > 0 && this.canAddAt(s, lv)) {
        this.applyDelta(lv, s, 1)
        return lv
      }
    }
    for (const lv of levelOrder) {
      if (lv === forbiddenLv || this.gain[lv][s] !== desiredGain) continue
      if (this.canAddAt(s, lv) && this.freePointAt(lv, s, maxSkillIdx, forbiddenLv)) {
        this.applyDelta(lv, s, 1)
        return lv
      }
    }
    return -1
  }

  addSinglePointViaDowngrade(
    s: number,
    desiredGain: 1 | 2,
    maxSkillIdx: number,
    crossClassOrderForSkill: (q: number) => number[],
    maxLv = this.numLevels - 1,
  ): number {
    let totalRem = 0
    for (let t = 0; t < this.numLevels; t++) totalRem += this.rem[t]
    if (totalRem < 1) return -1

    const L = this.numLevels
    for (let targetLv = maxLv; targetLv >= 0; targetLv--) {
      if (this.gain[targetLv][s] !== desiredGain || !this.canAddAt(s, targetLv)) continue

      const visited = new Uint8Array(L)
      const parentLv = new Int8Array(L).fill(-1)
      const parentSkill = new Int8Array(L).fill(-1)
      const queue: number[] = [targetLv]
      visited[targetLv] = 1
      let head = 0
      while (head < queue.length) {
        const u = queue[head++]
        for (let k = 0; k <= maxSkillIdx; k++) {
          if (this.x[u][k] <= 0) continue
          for (let v = 0; v < L; v++) {
            if (visited[v] || !this.canMoveSameGain(k, u, v)) continue
            visited[v] = 1
            parentLv[v] = u
            parentSkill[v] = k
            queue.push(v)
          }
        }
      }

      for (const u of queue) {
        for (let q = 0; q < s; q++) {
          if (this.x[u][q] <= 0 || this.gain[u][q] !== 2) continue
          if (!this.canRemoveAt(q, u)) continue

          const snap = this.snapshot()
          this.applyDelta(u, q, -1)
          const ccOrder = crossClassOrderForSkill(q)
          const c1 = this.addSinglePoint(q, 1, maxSkillIdx, ccOrder, u)
          const c2 = c1 !== -1 ? this.addSinglePoint(q, 1, maxSkillIdx, ccOrder, u) : -1

          if (c1 !== -1 && c2 !== -1 && this.rem[u] > 0) {
            let pathOk = true
            let cur = u
            while (cur !== targetLv) {
              const prev = parentLv[cur]
              const sk = parentSkill[cur]
              if (!this.canMoveSameGain(sk, prev, cur)) {
                pathOk = false
                break
              }
              this.applyDelta(prev, sk, -1)
              this.applyDelta(cur, sk, 1)
              cur = prev
            }
            if (pathOk && this.rem[targetLv] > 0 && this.canAddAt(s, targetLv)) {
              this.applyDelta(targetLv, s, 1)
              return targetLv
            }
          }

          this.restore(snap)
        }
      }
    }
    return -1
  }
}
