import './knowledge.css'

/** Prefill only. Sending remains an explicit action in the assistant. */
export function askFromRecord(prompt: string, source: string) {
  window.dispatchEvent(new CustomEvent('atrium:assistant', { detail: { prompt, source } }))
}
