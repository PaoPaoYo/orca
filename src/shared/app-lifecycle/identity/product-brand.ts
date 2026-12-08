export const TASKHUB_PRODUCT_NAME = 'OrcaTaskHub'

const PRODUCT_COPY_PATTERN = /`[^`]*`|https?:\/\/[^\s<>]+|(?<![\w./@-])Orca(?![\w/@-]|\.(?=\w))/g

export function brandProductCopy(template: string): string {
  return template.replaceAll(PRODUCT_COPY_PATTERN, (match) =>
    match === 'Orca' ? TASKHUB_PRODUCT_NAME : match
  )
}
