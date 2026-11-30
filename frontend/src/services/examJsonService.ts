import type { Exam } from '../domain/exam'

export function downloadExamJson(exam: Exam): void {
  const blob = new Blob([JSON.stringify(exam, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${exam.source_file.replace(/\.[^.]+$/, '') || 'exam'}.json`
  document.body.append(link)
  link.click()
  window.setTimeout(() => {
    link.remove()
    URL.revokeObjectURL(url)
  }, 1000)
}
