import { EventEmitter } from 'events';

class MebiusEventBus extends EventEmitter {}

export const events = new MebiusEventBus();
events.setMaxListeners(50);

export default events;
