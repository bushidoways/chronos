import { handleStressRequest, type StressRequest } from './messages';

self.onmessage = (event: MessageEvent<StressRequest>) => {
  self.postMessage(handleStressRequest(event.data));
};
