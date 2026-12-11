import coAdmin from '../.admin-data/coevolent-admin.js';
import coevolentjs from '../.admin-data/coevolent-client.js.txt';
import coevolentcss from '../.admin-data/coevolent-client.css.txt';
import blobjotjs from '../.admin-data/blobjot-client.js.txt';
import blobjotcss from '../.admin-data/blobjot-client.css.txt';
import readyRoomOperator from '../.admin-data/ready-room-operator.js';
import worker from './worker.js';
import campaigns from '../.admin-data/research.js';
import prospects from '../.admin-data/blobjot-prospects.js';
import view from './outreach/view.txt';
import script from './outreach/research.js.txt';
import styles from './outreach/research.css.txt';

const toolAssets={coevolent:{'client.js':coevolentjs,'client.css':coevolentcss},blobjot:{'client.js':blobjotjs,'client.css':blobjotcss}};
const research = new Map([...campaigns, ['view.txt', view], ['research.js', script], ['research.css', styles]]);
export default {
  fetch(request, env) {
    return worker.fetch(request, { ...env, research, prospects, readyRoomOperator, coAdmin, toolAssets });
  },
};
