export interface RecordEntry {
  id: string
  title: string
  kind: 'Email' | 'Text' | 'Call' | 'Appointment' | 'Incident' | 'Voicemail' | 'Holiday'
  person: string
  participantRef: string
  relatedParticipantRef?: string
  at: string
  excerpt: string
  location?: { lat: number; lng: number; evidence: 'Observed' | 'Estimated'; radiusMeters?: number }
  floor?: [number, number]
}

export const records: RecordEntry[] = [
  { id: 'M01', relatedParticipantRef: 'P02', title: 'Intake confirmation', kind: 'Email', person: 'Avery Chen', participantRef: 'P01', at: '2026-12-15T09:20:00Z', excerpt: 'Intake confirmed for the morning review.', location: { lat: 43.6532, lng: -79.3832, evidence: 'Observed' }, floor: [2, 2] },
  { id: 'M02', title: 'File transfer', kind: 'Text', person: 'Jordan Ellis', participantRef: 'P02', at: '2026-12-15T10:15:00Z', excerpt: 'The sample files are ready for review.', location: { lat: 43.6426, lng: -79.3871, evidence: 'Estimated', radiusMeters: 125 }, floor: [5, 2] },
  { id: 'M03', title: 'Review call', kind: 'Call', person: 'Avery Chen', participantRef: 'P01', at: '2026-12-16T14:00:00Z', excerpt: 'Discussed the outstanding document.' },
  { id: 'M04', title: 'Evidence review', kind: 'Appointment', person: 'Morgan Rao', participantRef: 'P03', at: '2026-12-17T11:30:00Z', excerpt: 'Meet in the records room.', location: { lat: 43.6595, lng: -79.3903, evidence: 'Observed' }, floor: [7, 5] },
  { id: 'M05', relatedParticipantRef: 'P03', title: 'Follow-up requested', kind: 'Voicemail', person: 'Jordan Ellis', participantRef: 'P02', at: '2026-12-18T16:00:00Z', excerpt: 'Please confirm the next review date.' },
  { id: 'M06', title: 'Extraction retry', kind: 'Incident', person: 'Morgan Rao', participantRef: 'P03', at: '2026-12-20T12:00:00Z', excerpt: 'The second extraction attempt completed.', floor: [3, 5] },
]

export interface Range { from: number; to: number }
export const day = 86_400_000
export const initialRange = { from: Date.UTC(2026, 11, 15), to: Date.UTC(2026, 11, 22) }
export const isoDay = (value: number) => new Date(value).toISOString().slice(0, 10)
export const dateTime = (value: string | number) => new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(value))

export function inRange(rows: RecordEntry[], range: Range) {
  return rows.filter(row => Date.parse(row.at) >= range.from && Date.parse(row.at) < range.to)
}

export function toggleReference(references: string[], reference: string) {
  return references.includes(reference) ? references.filter(item => item !== reference) : [...references, reference]
}

export function movePlayhead(at: number, next: number, range: Range) {
  return Number.isFinite(next) ? Math.min(range.to - 1, Math.max(range.from, next)) : at
}

export function nextMessage(rows: RecordEntry[], at: number, range: Range) {
  return inRange(rows, range).filter(row => row.kind === 'Email' || row.kind === 'Text' || row.kind === 'Voicemail')
    .map(row => Date.parse(row.at)).sort((a, b) => a - b).find(time => time > at)
}
