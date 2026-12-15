// Keep the static form hidden until a separate Kit form is provisioned.
const blog = import.meta.env.KIT_BLOG_FORM_ID?.trim();
const aiNews = import.meta.env.KIT_FORM_ID?.trim();
export const blogSignupEnabled = Boolean(
  aiNews && /^[1-9]\d*$/.test(aiNews) && blog && /^[1-9]\d*$/.test(blog) && blog !== aiNews && import.meta.env.KIT_API_KEY,
);
