import profilePhoto from '../assets/profile-photo.webp';
import siteData from './site.json';

// Editable content lives in site.json. The photo file is a fixed asset that the
// admin replaces in place, so page code can keep using Astro's optimized Image.
export const site = {
  ...siteData,
  photo: {
    src: profilePhoto,
    alt: siteData.photo.alt,
    caption: siteData.photo.caption,
  },
};
