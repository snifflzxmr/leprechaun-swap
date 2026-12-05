// JSON.stringify leaves `<` intact, so a value containing `</script>` breaks out of
// an inline script. Escape the HTML-sensitive characters before assigning to
// dangerouslySetInnerHTML. The result is still valid JSON.
export function jsonForInlineScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}
