export const en = {
  appTitle: 'My library · ai_book', brand: 'ai_book', readingRoom: 'A personal reading room',
  library: 'My library', libraryHeading: 'A little quiet.\nA few more pages.',
  libraryIntro: 'Your Persian books, just as they were written. Pick up where you left off.',
  addPdf: 'Add PDF', shelf: 'On your shelf', bookCount: '{count} books',
  emptyTitle: 'Every library begins with a book.',
  emptyBody: 'Choose a Persian PDF. Its original pages and your place will stay here, in this browser.',
  localBadge: 'Stored on this device', localNotice: 'Books stay in this browser. Clearing site data, private browsing, or browser storage cleanup can remove them. Keep your original PDFs.',
  importing: 'Adding your book…', loadingLibrary: 'Opening your library…', loadingBook: 'Opening your book…',
  pageLoading: 'Preparing page…', pageReady: 'Page {page} is ready.',
  openBook: 'Open book', continueReading: 'Continue reading', remove: 'Remove', removeBook: 'Remove {name}',
  pages: '{count} pages', lastPosition: 'Last opened at PDF page {page}', firstPage: 'Ready for your first page',
  returnLibrary: 'Back to library', reader: 'PDF reader', originalPdf: 'Original PDF',
  previous: 'Previous page', next: 'Next page', pageNumber: 'PDF page number',
  pageOf: 'of {total}', go: 'Go', pageRangeError: 'Enter a page from 1 to {total}.',
  fitWidth: 'Fit to width', zoomIn: 'Zoom in', zoomOut: 'Zoom out', zoomLevel: 'Zoom: {value}',
  pageCanvas: 'Original PDF page {page} of {total}. Visual page rendering; text is not reflowed.',
  saving: 'Saving your place…', saved: 'Your place is saved locally', saveError: 'Your place could not be saved. You can keep reading. Try saving again.',
  retrySave: 'Save again', settings: 'Reading settings', settingsHeading: 'Make room for reading',
  language: 'Interface language', languageHint: 'Only the interface changes. Your PDF stays in Persian, with its original layout.',
  close: 'Close', storageHeading: 'Your browser, your library', settingsPdf: 'Zoom changes the size of the original page. Interface fonts do not change the PDF.',
  removeHeading: 'Remove this book?', removeBody: 'The PDF, extracted text and saved position will be removed from this browser. Your original file is unaffected.',
  cancel: 'Keep book', confirmRemove: 'Remove book', removing: 'Removing…',
  invalidPdf: 'Choose a readable PDF file. Other file formats are not supported.',
  loadError: 'This PDF could not be opened. Try another PDF or an intact copy.',
  passwordError: 'Password-protected PDFs are not supported yet. Choose an unlocked copy.',
  renderError: 'This page could not be rendered. Retry, or try another page.',
  retry: 'Try again', sizeError: 'Choose a PDF smaller than 50 MiB.',
  pageLimitError: 'This reader currently supports PDFs with up to 1,000 pages.',
  storageError: 'Browser storage is unavailable or full. Free some space, allow site storage, then try again. Your other books have not been removed.',
  languageSaveError: 'The language changed, but this preference could not be saved in browser storage.',
  missingPdf: 'This book’s local PDF is missing. Remove its library entry and add the original PDF again.',
  browserError: 'Use a modern browser on localhost or HTTPS with browser storage enabled.',
  duplicate: 'This PDF is already in your library. Your saved place has been kept.',
  removed: 'Book removed from this browser.', dismiss: 'Dismiss message',
  skipContent: 'Skip to reading area', offline: 'You are offline. Already stored PDFs can still be read while this app is open.',
  fileHint: 'Persian PDFs · up to 50 MiB · stays local',
  bookText: 'Book text', textPreparing: 'Preparing text…', textProgress: '{count} of {total} pages saved',
  textProcessing: 'Extracting text one page at a time. You can keep reading.', textComplete: 'Text extraction is complete and saved locally.',
  textFailed: 'Some pages could not be extracted. Retry the unfinished pages.', textPaused: 'Extraction is paused; reopening the book resumes unfinished pages.',
  textStorageError: 'Extracted text could not be read or saved. Check browser storage and retry. The PDF remains available for reading.',
  textSessionChanged: 'This extraction session is no longer current. Retry to load the latest local results.',
  textProgressLabel: 'Text extraction progress', textView: 'Text version', rawText: 'Raw text', normalizedText: 'Normalized text',
  retryExtraction: 'Retry extraction', regenerateText: 'Regenerate text', textPage: 'PDF page {page}', printedLabel: 'Printed label:',
  showTextSource: 'Show original PDF page {page}', showOriginalPage: 'Show original page',
  noPageText: 'No accessible text was found on this page. No text has been invented.',
  textPageFailed: 'Text extraction failed for this page. Use Retry extraction.', textPagePending: 'Text for this page has not been saved yet.',
  textLayoutWarning: 'This page has rotated or non-horizontal text; reading order may be unreliable.',
  textSourceNote: 'Source buttons return to the original page. Precise visual highlighting is not provided. Extracted text stays in this browser; it does not confirm reading progress.',
} as const;

export type MessageKey = keyof typeof en;
export type Language = 'fa' | 'en';
export type Translate = (key: MessageKey, values?: Record<string, string | number>) => string;

const fa: Record<MessageKey, string> = {
  appTitle: 'کتابخانهٔ من · ai_book', brand: 'ai_book', readingRoom: 'گوشه‌ای برای خواندن',
  library: 'کتابخانهٔ من', libraryHeading: 'کمی آرامش،\nچند صفحه بیشتر.',
  libraryIntro: 'کتاب‌های فارسی شما، درست همان‌طور که نوشته شده‌اند. از همان‌جا که ماندید، ادامه دهید.',
  addPdf: 'افزودن PDF', shelf: 'در کتابخانهٔ شما', bookCount: '{count} کتاب',
  emptyTitle: 'هر کتابخانه با یک کتاب آغاز می‌شود.',
  emptyBody: 'یک PDF فارسی انتخاب کنید. صفحه‌های اصلی و جای مطالعه‌تان، همین‌جا در این مرورگر می‌مانند.',
  localBadge: 'ذخیره در همین دستگاه', localNotice: 'کتاب‌ها در این مرورگر ذخیره می‌شوند. پاک کردن داده‌های سایت، مرور خصوصی یا پاک‌سازی حافظهٔ مرورگر ممکن است آن‌ها را حذف کند. فایل اصلی PDF را نگه دارید.',
  importing: 'در حال افزودن کتاب…', loadingLibrary: 'در حال باز کردن کتابخانه…', loadingBook: 'در حال باز کردن کتاب…',
  pageLoading: 'در حال آماده‌سازی صفحه…', pageReady: 'صفحهٔ {page} آماده است.',
  openBook: 'باز کردن کتاب', continueReading: 'ادامهٔ مطالعه', remove: 'حذف', removeBook: 'حذف {name}',
  pages: '{count} صفحه', lastPosition: 'آخرین بار در صفحهٔ PDF: {page}', firstPage: 'آماده برای صفحهٔ اول',
  returnLibrary: 'بازگشت به کتابخانه', reader: 'نمایشگر PDF', originalPdf: 'PDF اصلی',
  previous: 'صفحهٔ قبل', next: 'صفحهٔ بعد', pageNumber: 'شمارهٔ صفحهٔ PDF',
  pageOf: 'از {total}', go: 'برو', pageRangeError: 'شماره‌ای بین ۱ تا {total} وارد کنید.',
  fitWidth: 'اندازهٔ عرض', zoomIn: 'بزرگ‌نمایی', zoomOut: 'کوچک‌نمایی', zoomLevel: 'بزرگ‌نمایی: {value}',
  pageCanvas: 'صفحهٔ اصلی PDF: {page} از {total}. نمایش تصویری صفحه؛ متن بازچینی نشده است.',
  saving: 'در حال ذخیرهٔ جای مطالعه…', saved: 'جای مطالعه در این مرورگر ذخیره شد', saveError: 'جای مطالعه ذخیره نشد. می‌توانید خواندن را ادامه دهید و دوباره ذخیره کنید.',
  retrySave: 'ذخیرهٔ دوباره', settings: 'تنظیمات مطالعه', settingsHeading: 'فضایی برای خواندن',
  language: 'زبان رابط', languageHint: 'فقط زبان رابط تغییر می‌کند. کتاب شما با متن فارسی و صفحه‌آرایی اصلی باقی می‌ماند.',
  close: 'بستن', storageHeading: 'مرورگر شما، کتابخانهٔ شما', settingsPdf: 'بزرگ‌نمایی فقط اندازهٔ صفحهٔ اصلی را تغییر می‌دهد. قلم رابط، نوشته‌های PDF را عوض نمی‌کند.',
  removeHeading: 'این کتاب حذف شود؟', removeBody: 'PDF، متن استخراج‌شده و جای مطالعهٔ ذخیره‌شده از این مرورگر حذف می‌شوند. فایل اصلی شما تغییری نمی‌کند.',
  cancel: 'نگه‌داشتن کتاب', confirmRemove: 'حذف کتاب', removing: 'در حال حذف…',
  invalidPdf: 'یک فایل PDF خوانا انتخاب کنید. قالب‌های دیگر پشتیبانی نمی‌شوند.',
  loadError: 'این PDF باز نشد. فایل دیگری یا نسخهٔ سالم کتاب را امتحان کنید.',
  passwordError: 'PDF رمزدار هنوز پشتیبانی نمی‌شود. نسخهٔ بدون رمز را انتخاب کنید.',
  renderError: 'این صفحه نمایش داده نشد. دوباره تلاش کنید یا صفحهٔ دیگری را باز کنید.',
  retry: 'تلاش دوباره', sizeError: 'یک PDF کوچک‌تر از ۵۰ مگابایت (MiB) انتخاب کنید.',
  pageLimitError: 'این نمایشگر فعلاً PDF با حداکثر ۱۰۰۰ صفحه را پشتیبانی می‌کند.',
  storageError: 'حافظهٔ مرورگر در دسترس نیست یا پر شده است. کمی فضا آزاد کنید، ذخیرهٔ دادهٔ سایت را مجاز کنید و دوباره تلاش کنید. کتاب‌های دیگر حذف نشده‌اند.',
  languageSaveError: 'زبان تغییر کرد، اما این انتخاب در حافظهٔ مرورگر ذخیره نشد.',
  missingPdf: 'PDF محلی این کتاب پیدا نشد. کتاب را از فهرست حذف و فایل اصلی را دوباره اضافه کنید.',
  browserError: 'از مرورگر به‌روز با نشانی localhost یا HTTPS و امکان ذخیرهٔ داده استفاده کنید.',
  duplicate: 'این PDF در کتابخانه موجود است. جای مطالعهٔ قبلی حفظ شد.',
  removed: 'کتاب از این مرورگر حذف شد.', dismiss: 'بستن پیام',
  skipContent: 'رفتن به فضای مطالعه', offline: 'آفلاین هستید. تا وقتی برنامه باز است، می‌توانید PDFهای ذخیره‌شده را بخوانید.',
  fileHint: 'PDF فارسی · تا ۵۰ مگابایت (MiB) · فقط در این مرورگر',
  bookText: 'متن کتاب', textPreparing: 'در حال آماده‌سازی متن…', textProgress: '{count} از {total} صفحه ذخیره شده',
  textProcessing: 'متن صفحه‌به‌صفحه استخراج می‌شود. می‌توانید خواندن را ادامه دهید.', textComplete: 'استخراج متن کامل شد و در این مرورگر ذخیره شد.',
  textFailed: 'متن بعضی صفحه‌ها استخراج نشد. صفحه‌های باقی‌مانده را دوباره پردازش کنید.', textPaused: 'استخراج متوقف شده؛ با باز کردن دوبارهٔ کتاب، صفحه‌های باقی‌مانده پردازش می‌شوند.',
  textStorageError: 'متن استخراج‌شده خوانده یا ذخیره نشد. حافظهٔ مرورگر را بررسی و دوباره تلاش کنید. PDF همچنان برای مطالعه در دسترس است.',
  textSessionChanged: 'این نوبت استخراج دیگر معتبر نیست. برای دریافت آخرین نتیجهٔ محلی دوباره تلاش کنید.',
  textProgressLabel: 'پیشرفت استخراج متن', textView: 'نسخهٔ متن', rawText: 'متن خام', normalizedText: 'متن نرمال‌شده',
  retryExtraction: 'تلاش دوبارهٔ استخراج', regenerateText: 'استخراج مجدد متن', textPage: 'صفحهٔ PDF: {page}', printedLabel: 'شمارهٔ چاپی:',
  showTextSource: 'نمایش صفحهٔ اصلی PDF: {page}', showOriginalPage: 'نمایش صفحهٔ اصلی',
  noPageText: 'متن قابل استخراجی در این صفحه پیدا نشد. متنی جایگزین نشده است.',
  textPageFailed: 'متن این صفحه استخراج نشد. «تلاش دوبارهٔ استخراج» را انتخاب کنید.', textPagePending: 'متن این صفحه هنوز ذخیره نشده است.',
  textLayoutWarning: 'این صفحه متن چرخیده یا غیر افقی دارد؛ ترتیب خواندن ممکن است قابل اعتماد نباشد.',
  textSourceNote: 'دکمهٔ منبع به صفحهٔ اصلی برمی‌گردد؛ برجسته‌سازی دقیق ارائه نمی‌شود. متن فقط در همین مرورگر می‌ماند و تأیید پیشرفت خواندن نیست.',
};

export function translator(language: Language): Translate {
  return (key, values = {}) => {
    let message: string = (language === 'fa' ? fa : en)[key];
    for (const [name, value] of Object.entries(values)) message = message.replaceAll(`{${name}}`, String(value));
    return message;
  };
}

export function parsePage(value: string) {
  const ascii = value.trim().replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x0660));
  return /^\d+$/.test(ascii) ? Number(ascii) : NaN;
}
