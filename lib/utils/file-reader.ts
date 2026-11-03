/**
 * Converts a browser `File` object into a base64 `data:` URI string.
 *
 * @param file - Image file selected or dropped by the user.
 * @returns Promise resolving to the base64 data URI.
 */
export function readFileAsDataUri(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result)
      } else {
        reject(new Error("Failed to read file as data URI."))
      }
    }
    reader.onerror = () => {
      reject(new Error("Error reading uploaded image file."))
    }
    reader.readAsDataURL(file)
  })
}
