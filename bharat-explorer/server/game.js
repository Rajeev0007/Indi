// The game engine lives in client/js/shared/engine so it can also run offline in the browser/app.
// On the server it saves to files in DATA_DIR.
import { Game as Engine } from '../client/js/shared/engine/game.js';
import { FileStorage } from './storage.js';

export { storyPieces } from '../client/js/shared/engine/game.js';

export class Game extends Engine {
  constructor({ dataDir }) {
    super({ storage: new FileStorage(dataDir) });
  }
}
