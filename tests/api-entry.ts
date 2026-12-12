import {api} from '../lib/ubu-api';
export default {
  fetch(request: Request) {
    return api(request, new URL(request.url).pathname.replace('/api/', ''));
  },
};
