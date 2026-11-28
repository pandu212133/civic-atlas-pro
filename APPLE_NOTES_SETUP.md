# Apple Notes Integration & Shortcut Setup

Apple does not allow web applications to directly write to Apple's private Notes SQLite database. Civic Atlas Pro integrates with Apple Notes safely through two supported mechanisms:

## Method 1: Native iOS Share Sheet (Recommended)
1. Open any article/editorial note or Periodic Compilation.
2. Tap **Share / Apple Notes**.
3. On iPhone/iPad/macOS Safari, the system Share Sheet opens with both formatted text and the generated `.docx` file (where file sharing is supported).
4. Select **Notes** from the Share Sheet, pick your folder (e.g., `UPSC Current Affairs`), and tap **Save**.

## Method 2: Copy Formatted Note / Plain Text
- Tap **Copy Note** to copy clean Markdown/text directly to the iOS clipboard and paste into Apple Notes.

## Method 3: Optional Apple Shortcut (`Civic Atlas Save to Notes`)
1. Open the **Shortcuts** app on iPhone or Mac and tap **+**.
2. Name the Shortcut **exactly**: `Civic Atlas Save to Notes` (or customize the name in app preferences).
3. Add Action **Receive Input** (`Shortcut Input` of type `Text` from `Nowhere` / URL scheme).
4. Add Action **Create Note** with `Shortcut Input` in your chosen folder (e.g. `Civic Atlas`), or enable **Open When Run** = Off.
5. In Civic Atlas Pro, tapping **Apple Shortcut** invokes:
   `shortcuts://run-shortcut?name=Civic%20Atlas%20Save%20to%20Notes&input=text&text=...`
