import {api} from '../lib/api/_router';
export default {
  fetch(request: Request) {
    return api(request, new URL(request.url).pathname.replace('/api/', ''));
  },
};
