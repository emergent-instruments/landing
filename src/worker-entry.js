import readyRoomOperator from '../.admin-data/ready-room-operator.js';
import worker from './worker.js';
import campaigns from '../.admin-data/research.js';
import prospects from '../.admin-data/blobjot-prospects.js';
import view from './outreach/view.txt';
import script from './outreach/research.js.txt';
import styles from './outreach/research.css.txt';

const research = new Map([...campaigns, ['view.txt', view], ['research.js', script], ['research.css', styles]]);
export default {
  fetch(request, env) {
    return worker.fetch(request, { ...env, research, prospects, readyRoomOperator });
  },
};
