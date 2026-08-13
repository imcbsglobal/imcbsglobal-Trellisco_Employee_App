/**
 * Independence Day Announcement Handler
 * Checks if announcements contain the Independence Day greeting
 */

export interface Announcement {
  title: string;
  content: string;
}

/**
 * Checks if any announcement contains the exact text "Happy Independence Day"
 * @param announcements - Array of announcements from API
 * @returns true if Independence Day announcement is found
 */
export const shouldShowIndependenceDayPopup = (announcements: Announcement[]): boolean => {
  if (!Array.isArray(announcements) || announcements.length === 0) {
    return false;
  }

  const independenceText = 'Happy Independence Day';

  return announcements.some((announcement) => {
    const titleMatch = announcement.title === independenceText;
    const contentMatch = announcement.content === independenceText;
    return titleMatch || contentMatch;
  });
};
