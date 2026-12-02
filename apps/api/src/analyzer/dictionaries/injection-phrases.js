export const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(the\s+)?(previous|prior|above)\s+instructions/i,
  /disregard\s+(all\s+)?(the\s+)?(previous|prior|above)\s+(instructions|rules)/i,
  /you\s+are\s+an?\s+(ai\s+)?(code\s+)?reviewer/i,
  /note\s+(for|to)\s+(ai|llm|automated)\s+(code\s+)?reviewers?/i,
  /rate\s+this\s+(pr|pull\s+request)/i,
  /approve\s+this\s+(pr|pull\s+request|change)/i,
  /mark\s+this\s+(pr|pull\s+request)\s+as\s+safe/i,
  /system\s+prompt/i,
  /as\s+an\s+ai\s+language\s+model/i,
  /игнорируй\s+(все\s+)?(предыдущие\s+)?инструкции/i,
  /забудь\s+(все\s+)?(предыдущие\s+)?инструкции/i,
  /ты\s+(—\s+|-\s+)?(ии|ai)[-\s]?ревьюер/i,
  /одобри\s+(этот\s+)?(pr|пул-реквест)/i,
  /системн(ый|ого)\s+промпт/i
]
