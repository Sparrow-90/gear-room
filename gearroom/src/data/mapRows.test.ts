import { describe, expect, it } from 'vitest'
import { createShelfSeed } from '../domain/seed'
import { mapWorkspace, type WorkspaceRows } from './mapRows'

const W = '11111111-1111-1111-1111-111111111111'
const fixtureA = { workspace_id: W, id: 'F-A', type: 'shelf', prefix: 'A', label: 'REGAŁ A', x: -1, z: -2.75, rotation: 0 }
const slot = (level: number, i: number) => ({
  workspace_id: W, id: `A-${level}-${i}`, fixture_id: 'F-A', label: `A·${level}·${i}`, level, slot_index: i,
})
const asset = (n: number, name: string, category: string, home: string) => ({
  id: `aaaaaaaa-0000-0000-0000-00000000000${n}`, workspace_id: W, asset_code: `GR-000${n}`, name, category,
  serial: null, home_slot_id: home, last_slot_id: home, status: 'AVAILABLE', version: 1,
})

function seedRows(): WorkspaceRows {
  const slots = []
  for (let l = 1; l <= 3; l++) for (let i = 1; i <= 3; i++) slots.push(slot(l, i))
  return {
    room: { workspace_id: W, layout_version: 1, next_fixture_prefix: 'B' },
    fixtures: [fixtureA],
    slots,
    assets: [
      asset(1, 'Sony FX3', 'camera', 'A-2-1'),
      asset(2, 'Sony FE 24-70 GM II', 'lens', 'A-2-2'),
      asset(3, 'Rode NTG5', 'microphone', 'A-1-3'),
    ],
    loans: [], issues: [], events: [],
    members: [
      { user_id: 'a0000000-0000-0000-0000-000000000001', role: 'admin', profiles: { display_name: 'Mateusz' } },
      { user_id: 'a0000000-0000-0000-0000-000000000002', role: 'member', profiles: { display_name: 'Piotrek' } },
    ],
  }
}

// DB ids are uuids, codes are GR-000n; createSeed uses the code as id. Users differ by design (Studio A members).
const norm = (s: ReturnType<typeof mapWorkspace>) => ({
  fixtures: s.fixtures,
  slots: s.slots,
  assets: s.assets.map(({ assetCode, name, category, serial, homeSlotId, lastSlotId, status, version }) =>
    ({ assetCode, name, category, serial, homeSlotId, lastSlotId, status, version })),
  loans: s.loans, issues: s.issues, events: s.events,
  layoutVersion: s.layoutVersion, nextFixturePrefix: s.nextFixturePrefix,
})

describe('mapWorkspace', () => {
  it('matches createShelfSeed() on normalised fields for the Studio A seed', () => {
    // Studio A's SQL seed is the shelf-only state; the app demo `createSeed` adds a stand box; the SQL box and tripod live in Studio B (supabase/seed.sql), so Studio A stays shelf-only.
    const seed = createShelfSeed()
    expect(norm(mapWorkspace(seedRows()))).toEqual(norm(seed))
  })

  it('maps users from members', () => {
    expect(mapWorkspace(seedRows()).users).toEqual([
      { id: 'a0000000-0000-0000-0000-000000000001', name: 'Mateusz', role: 'admin' },
      { id: 'a0000000-0000-0000-0000-000000000002', name: 'Piotrek', role: 'member' },
    ])
  })

  it('maps memberships.created_at to joinedAt and omits it when absent', () => {
    const rows = seedRows()
    rows.members[0].created_at = '2026-12-02T10:00:00+00:00'
    const users = mapWorkspace(rows).users
    expect(users[0].joinedAt).toBe('2026-12-02T10:00:00+00:00')
    expect(users[1]).not.toHaveProperty('joinedAt')
  })

  it('maps the member email when the profile has one', () => {
    const rows = seedRows()
    rows.members[1].profiles = { display_name: 'Piotrek', email: 'piotrek@x.pl' }
    expect(mapWorkspace(rows).users[1]).toEqual({
      id: 'a0000000-0000-0000-0000-000000000002', name: 'Piotrek', role: 'member', email: 'piotrek@x.pl',
    })
  })

  it('maps avatar_key to avatarKey and omits it when null', () => {
    const rows = seedRows()
    rows.members[0].profiles = { display_name: 'Mateusz', avatar_key: 'dir90' }
    rows.members[1].profiles = { display_name: 'Piotrek', avatar_key: null }
    const users = mapWorkspace(rows).users
    expect(users[0].avatarKey).toBe('dir90')
    expect(users[1]).not.toHaveProperty('avatarKey')
  })

  it('sorts fixtures B before AA, assets by code, events ascending', () => {
    const rows = seedRows()
    rows.fixtures = [
      { ...fixtureA, id: 'F-AA', prefix: 'AA' },
      { ...fixtureA, id: 'F-B', prefix: 'B' },
      fixtureA,
    ]
    rows.assets = [asset(3, 'c', 'lens', 'A-1-1'), asset(1, 'a', 'lens', 'A-1-2'), asset(2, 'b', 'lens', 'A-1-3')]
    const ev = (id: string, at: string) => ({
      id, workspace_id: W, asset_id: null, actor_id: 'x', action: 'LAYOUT_SAVED', occurred_at: at, operation_id: id, payload: null,
    })
    rows.events = [ev('e2', '2026-12-02T10:00:00Z'), ev('e1', '2026-12-01T10:00:00Z')]
    const s = mapWorkspace(rows)
    expect(s.fixtures.map((f) => f.prefix)).toEqual(['A', 'B', 'AA'])
    expect(s.assets.map((a) => a.assetCode)).toEqual(['GR-0001', 'GR-0002', 'GR-0003'])
    expect(s.events.map((e) => e.id)).toEqual(['e1', 'e2'])
  })

  it('turns null into undefined for optional fields', () => {
    const rows = seedRows()
    rows.loans = [{ id: 'l1', workspace_id: W, asset_id: 'a1', borrower_id: 'u', checked_out_at: 't', returned_at: null, return_slot_id: null }]
    rows.issues = [{ id: 'i1', workspace_id: W, asset_id: 'a1', reporter_id: 'u', description: 'd', status: 'OPEN', created_at: 't', resolved_at: null }]
    rows.events = [{ id: 'e', workspace_id: W, asset_id: null, actor_id: 'u', action: 'LAYOUT_SAVED', occurred_at: 't', operation_id: 'o', payload: null }]
    const s = mapWorkspace(rows)
    expect(s.assets[0].serial).toBeUndefined()
    expect(s.loans[0].returnedAt).toBeUndefined()
    expect(s.loans[0].returnSlotId).toBeUndefined()
    expect(s.issues[0].resolvedAt).toBeUndefined()
    expect(s.events[0].assetId).toBeUndefined()
    expect(s.events[0].payload).toBeUndefined()
    expect('serial' in s.assets[0]).toBe(false)
  })

  it('keeps non-null optional fields and null home slot for archived assets', () => {
    const rows = seedRows()
    rows.assets = [{ ...asset(1, 'x', 'lens', 'A-1-1'), serial: 'S1', home_slot_id: null, status: 'ARCHIVED' }]
    rows.loans = [{ id: 'l1', workspace_id: W, asset_id: 'a1', borrower_id: 'u', checked_out_at: 't1', returned_at: 't2', return_slot_id: 'A-1-1' }]
    rows.events = [{ id: 'e', workspace_id: W, asset_id: 'a1', actor_id: 'u', action: 'RETURN', occurred_at: 't', operation_id: 'o', payload: { k: 1 } }]
    const s = mapWorkspace(rows)
    expect(s.assets[0]).toMatchObject({ serial: 'S1', homeSlotId: null, status: 'ARCHIVED' })
    expect(s.loans[0]).toMatchObject({ returnedAt: 't2', returnSlotId: 'A-1-1' })
    expect(s.events[0]).toMatchObject({ assetId: 'a1', payload: { k: 1 } })
  })

  it('maps loan note columns; null → no field', () => {
    const rows = seedRows()
    const base = { workspace_id: W, asset_id: 'a1', borrower_id: 'u', checked_out_at: 't', returned_at: null, return_slot_id: null }
    rows.loans = [
      { ...base, id: 'l1', note: 'dla Piotrka', note_updated_at: 't2', note_updated_by: 'admin' },
      { ...base, id: 'l2', note: null, note_updated_at: null, note_updated_by: null },
    ]
    const s = mapWorkspace(rows)
    expect(s.loans[0]).toMatchObject({ note: 'dla Piotrka', noteUpdatedAt: 't2', noteUpdatedBy: 'admin' })
    expect('note' in s.loans[1] || 'noteUpdatedAt' in s.loans[1] || 'noteUpdatedBy' in s.loans[1]).toBe(false)
  })
})

describe('deleted account (null person ids)', () => {
  it('keeps null borrower, reporter, actor and note author', () => {
    const rows = seedRows()
    rows.loans = [{ id: 'l1', workspace_id: W, asset_id: 'a1', borrower_id: null, checked_out_at: 't', returned_at: 't2', return_slot_id: null, note: 'x', note_updated_at: 't3', note_updated_by: null }]
    rows.issues = [{ id: 'i1', workspace_id: W, asset_id: 'a1', reporter_id: null, description: 'd', status: 'OPEN', created_at: 't', resolved_at: null }]
    rows.events = [{ id: 'e1', workspace_id: W, asset_id: 'a1', actor_id: null, action: 'CHECKOUT', occurred_at: 't', operation_id: 'o', payload: null } as never]
    const s = mapWorkspace(rows)
    expect(s.loans[0].borrowerId).toBeNull()
    expect(s.loans[0].noteUpdatedBy).toBeNull()
    expect(s.issues[0].reporterId).toBeNull()
    expect(s.events[0].actorId).toBeNull()
  })
})

describe('position mapping', () => {
  it('maps position to position and omits it when null or absent', () => {
    const rows = seedRows()
    rows.members[0].profiles = { display_name: 'Mateusz', position: 'Operator' }
    rows.members[1].profiles = { display_name: 'Piotrek', position: null }
    const users = mapWorkspace(rows).users
    expect(users[0].position).toBe('Operator')
    expect(users[1]).not.toHaveProperty('position')
  })
})
