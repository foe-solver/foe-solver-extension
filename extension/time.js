// The time left as the window and the menu tell it.
import { t } from '../server/web/i18n.js';

/** A time ahead in hours and minutes: an hour and more to the nearest minute (ten hours to ripen are recorded as 36 000.27 s),
 * less with a begun minute as a whole one, never 0 before the moment. No part of 0 is told. */
export function lasting(seconds) {
  const minutes = seconds < 3600 ? Math.ceil(seconds / 60) : Math.round(seconds / 60);
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  if (!h) return t('window-minutes', { m });
  return m ? t('window-hours', { h, m }) : t('window-hours-whole', { h });
}
