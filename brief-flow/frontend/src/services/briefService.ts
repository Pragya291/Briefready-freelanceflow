import { api, type StructuredBriefResponse } from './api'

export interface AnalyzedBrief {
  confirmed: string[]
  unclear: string[]
  missing: string[]
  original: string
  deliverables: string[]
  questions: string[]
  analysisMethod: StructuredBriefResponse['analysis_method']
  notice: string
}

export async function analyzeBrief(requestText: string, signal?: AbortSignal): Promise<AnalyzedBrief> {
  const result = await api.analyzeBrief(requestText, signal)
  return {
    confirmed: result.confirmed_requirements,
    unclear: result.unclear_requirements,
    missing: result.missing_decisions,
    original: result.original_request,
    deliverables: result.deliverables,
    questions: result.client_questions,
    analysisMethod: result.analysis_method,
    notice: result.notice,
  }
}
