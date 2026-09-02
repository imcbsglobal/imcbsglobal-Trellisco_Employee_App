/**
 * Onam Experience Handler
 * Checks if announcements contain the Onam greeting
 */

export interface Announcement {
  title: string;
  content: string;
}

/**
 * Checks if any announcement contains the exact text "Happy Onam"
 * @param announcements - Array of announcements from API
 * @returns true if Onam announcement is found
 */
export const shouldShowOnamExperience = (announcements: Announcement[]): boolean => {
  if (!Array.isArray(announcements) || announcements.length === 0) {
    return false;
  }

  const onamText = 'Happy Onam';

  return announcements.some((announcement) => {
    const titleMatch = announcement.title === onamText;
    const contentMatch = announcement.content === onamText;
    return titleMatch || contentMatch;
  });
};
