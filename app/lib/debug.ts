// Debug logging utility
export function debugLog(location: string, message: string, data: any, hypothesisId: string) {
  // In production, you might want to disable or send to a logging service
  if (process.env.NODE_ENV === 'development') {
    console.log(`[${location}] ${message}`, data);
  }
}

