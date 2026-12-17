/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */
import {
  AjaxCall, BackgroundJobPollingStatus, dataObjects, dates, DoEntity, JsonObject, ObjectFactory, scout, Session, System, systems, UiNotificationDo, UiNotificationPoller, UiNotificationRequest, UiNotificationResponse, uiNotifications
} from '../../src/index';
import {UiNotificationsMock} from '../../src/testing/index';

describe('uiNotifications', () => {

  beforeAll(() => {
    ObjectFactory.get().register(UiNotificationPoller, () => new SpecUiNotificationPoller());
    // Unregister mock installed by JasmineScout
    UiNotificationsMock.unregister();
  });

  afterAll(() => {
    ObjectFactory.get().unregister(UiNotificationPoller);
    // re-register mock to disable polling for other specs
    UiNotificationsMock.register();
  });

  beforeEach(() => {
    jasmine.Ajax.install();
  });

  afterEach(() => {
    jasmine.Ajax.uninstall();
    jasmine.clock().uninstall();
  });

  function mostRecentRequestData() {
    return jasmine.Ajax.requests.mostRecent().data();
  }

  async function respondToMostRecentRequestAndWaitForNext(responseText: string) {
    let requestCount = jasmine.Ajax.requests.count();
    jasmine.Ajax.requests.mostRecent().respondWith({
      status: 200,
      responseText
    });
    await waitForRequestCount(requestCount + 1);
  }

  /**
   * Waits until the poller has actually issued its next request (see UiNotificationPoller#_schedulePoll), instead
   * of guessing a fixed delay with sleep().
   */
  async function waitForRequestCount(count: number): Promise<void> {
    for (let i = 0; jasmine.Ajax.requests.count() < count; i++) {
      if (i > 1000) {
        throw new Error(`Timed out waiting for request count to reach ${count}, current count is ${jasmine.Ajax.requests.count()}`);
      }
      await sleep(1);
    }
  }

  function pollers(): Map<string, SpecUiNotificationPoller> {
    return new Map<string, SpecUiNotificationPoller>(Array.from(uiNotifications.systems.entries())
      .filter(([, system]) => !!system.poller)
      .map(([name, system]) => [name, system.poller as SpecUiNotificationPoller]));
  }

  describe('subscribe', () => {
    it('starts the poller if the first topic is subscribed', () => {
      expect(pollers().size).toBe(0);

      uiNotifications.subscribe('aaa', () => undefined);
      expect(pollers().size).toBe(1);

      let poller = pollers().get('main');
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);
    });

    it('registers the topics in the poller to send them as data', () => {
      uiNotifications.subscribe('aaa', () => undefined);

      let poller = pollers().get('main');
      expect(Array.from(poller.topics)).toEqual(['aaa']);
      expect(mostRecentRequestData()['topics']).toEqual([{_type: 'scout.Topic', name: 'aaa'}]);

      uiNotifications.subscribe('aaa', () => undefined);
      expect(Array.from(poller.topics)).toEqual(['aaa']); // unchanged

      uiNotifications.subscribe('bbb', () => undefined);
      expect(Array.from(poller.topics)).toEqual(['aaa', 'bbb']);
      expect(mostRecentRequestData()['topics']).toEqual([{_type: 'scout.Topic', name: 'aaa'}, {_type: 'scout.Topic', name: 'bbb'}]);
    });

    it('restarts the poller if a new topic is subscribed', () => {
      uiNotifications.subscribe('aaa', () => undefined);
      let poller = pollers().get('main');
      expect(mostRecentRequestData()['topics']).toEqual([{_type: 'scout.Topic', name: 'aaa'}]);

      poller.one('propertyChange:status', event => event.newValue === BackgroundJobPollingStatus.STOPPED);
      uiNotifications.subscribe('bbb', () => undefined);
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);
      expect(mostRecentRequestData()['topics']).toEqual([{_type: 'scout.Topic', name: 'aaa'}, {_type: 'scout.Topic', name: 'bbb'}]);
    });

    it('executes the handlers for the received notifications', async () => {
      let receivedMsgAaa: DoEntity;
      uiNotifications.subscribe('aaa', event => {
        receivedMsgAaa = event.message;
      });
      let receivedMsgBbb: DoEntity;
      uiNotifications.subscribe('bbb', event => {
        receivedMsgBbb = event.message;
      });
      let receivedMsgCcc: DoEntity;
      uiNotifications.subscribe('ccc', event => {
        receivedMsgCcc = event.message;
      });

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '1',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: new Date(),
          message: {
            a: 'aaa'
          } as JsonObject
        }, {
          id: '2',
          topic: 'bbb',
          nodeId: 'node1',
          creationTime: new Date(),
          message: {
            b: 'bbb'
          } as JsonObject
        }, {
          id: '3',
          topic: 'zzz',
          nodeId: 'node1',
          creationTime: new Date(),
          message: {
            z: 'zzz'
          } as JsonObject
        }]
      });

      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response));
      expect(receivedMsgAaa['a']).toBe('aaa');
      expect(receivedMsgBbb['b']).toBe('bbb');
      expect(receivedMsgCcc).toBeUndefined();
    });

    it('does not execute the handler if the notification is already known', async () => {
      let receivedMessages = [];
      uiNotifications.subscribe('aaa', event => {
        receivedMessages.push(event.message);
      });
      let poller = pollers().get('main');

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: new Date(),
          message: {
            id: '1'
          } as JsonObject
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response));
      expect(poller.notifications.get('aaa').get('node1').length).toBe(1);
      expect(receivedMessages.length).toBe(1);

      response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: new Date(),
          message: {
            id: '1'
          } as JsonObject
        }, {
          id: '101',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: new Date(),
          message: {
            id: '2'
          } as JsonObject
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response));
      expect(poller.notifications.get('aaa').get('node1').length).toBe(2);
      expect(receivedMessages.length).toBe(2);
      expect(receivedMessages[0].id).toBe('1');
      expect(receivedMessages[1].id).toBe('2');
    });

    it('does not execute the handlers for the start subscription notification', async () => {
      let receivedMsg: DoEntity;
      uiNotifications.subscribe('aaa', event => {
        receivedMsg = event.message;
      });

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 21:44:13.000'),
          subscriptionStart: true
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response));
      // New request started with lastNotifications set
      expect(mostRecentRequestData()['topics']).toEqual([{
        _type: 'scout.Topic',
        name: 'aaa', lastNotifications: [
          {_type: 'scout.UiNotification', id: '100', creationTime: '2023-09-16 21:44:13.000', nodeId: 'node1'}
        ]
      }]);

      expect(receivedMsg).toBeUndefined();
    });

    it('can handle subscription and regular notifications in same response', async () => {
      let receivedMessages = [];
      uiNotifications.subscribe('aaa', event => {
        receivedMessages.push(event.message);
      });

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: new Date(),
          subscriptionStart: true
        }, {
          id: '101',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: new Date(),
          message: {
            a: '1'
          } as JsonObject
        }, {
          id: '102',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: new Date(),
          message: {
            a: '2'
          } as JsonObject
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response));

      expect(receivedMessages.length).toBe(2);
      expect(receivedMessages[0]['a']).toBe('1');
      expect(receivedMessages[1]['a']).toBe('2');
    });

    it('resolves the return value as soon as the subscriptionStart notification arrives', done => {
      uiNotifications.subscribe('aaa', () => undefined).then(topic => {
        expect(topic).toEqual('aaa');
        done();
      });

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 21:44:13.000'),
          subscriptionStart: true
        }]
      });
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 200,
        responseText: dataObjects.stringify(response)
      });
    });

    it('does not resolve the return value if the subscriptionStart for another topic arrives', async () => {
      let called = false;

      uiNotifications.subscribe('aaa', () => undefined).then(topic => {
        called = false;
      });

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'bbb',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 21:44:13.000'),
          subscriptionStart: true
        }]
      });

      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response));
      expect(called).toBe(false); // Still false
    });

    it('is resolved if there are already notifications in the history', async () => {
      const firstSubscription = uiNotifications.subscribe('aaa', () => undefined);

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 21:44:13.000'),
          subscriptionStart: true
        }]
      });
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 200,
        responseText: dataObjects.stringify(response)
      });
      // Subscribing restarts the poller, which would abort the call before the response is processed
      await firstSubscription;

      const topic = await uiNotifications.subscribe('aaa', () => undefined);
      expect(topic).toEqual('aaa');
    });

    it('rejects if an error is returned', done => {
      uiNotifications.subscribe('aaa', () => undefined).catch(error => {
        expect(error).toBeDefined();
        done();
      });

      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 500
      });
    });

    it('rejects if server does not allow it', done => {
      expect().nothing(); // suppress warning "spec has no expectations"

      let errors = [];
      uiNotifications.subscribe('aaa', () => undefined).catch(error => {
        errors.push(error);
      });
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 403
      });

      uiNotifications.subscribe('aaa', () => undefined).catch(error => {
        errors.push(error);
        if (errors.length === 2) {
          done();
        }
      });
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 401
      });
    });

    it('does not register the handler on errors', async () => {
      let handler = () => undefined;

      let subscribePromise = uiNotifications.subscribe('aaa', handler).catch(error => {
        expect(error).toBeDefined();
      });

      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 500
      });
      await subscribePromise;

      // Handler must not be registered and poller must not be running after an unsuccessful subscribe
      let system = uiNotifications.systems.get(System.MAIN_SYSTEM);
      expect(system.events.count()).toBe(0);
      expect(system.poller).toBe(null);
    });

    it('starts a poller per system', () => {
      systems.getOrCreate('sys2');
      expect(pollers().size).toBe(0);

      uiNotifications.subscribe('aaa', () => undefined);
      expect(pollers().size).toBe(1);

      let poller = pollers().get('main');
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);

      uiNotifications.subscribe('bbb', () => undefined, 'sys2');
      expect(pollers().size).toBe(2);

      let poller2 = pollers().get('sys2');
      expect(poller2.status).toBe(BackgroundJobPollingStatus.RUNNING);
      expect(poller2).not.toBe(poller);

      uiNotifications.subscribe('ccc', () => undefined, 'sys2');
      expect(pollers().size).toBe(2); // Still 2
    });

    it('automatically registers system on subscribe', () => {
      expect(pollers().size).toBe(0);
      expect(() => uiNotifications.subscribe('aaa', () => undefined, 'unknown_system')).not.toBeFalsy();
    });

    it('sends the last received notifications per topic and node', async () => {
      uiNotifications.subscribe('aaa', () => undefined);
      expect(mostRecentRequestData()['topics']).toEqual([{_type: 'scout.Topic', name: 'aaa'}]);

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '1',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 21:44:13.000'),
          message: {}
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response));
      expect(mostRecentRequestData()['topics']).toEqual([{
        _type: 'scout.Topic',
        name: 'aaa',
        lastNotifications: [
          {_type: 'scout.UiNotification', id: '1', creationTime: '2023-09-16 21:44:13.000', nodeId: 'node1'}
        ]
      }]);

      uiNotifications.subscribe('bbb', () => undefined);
      expect(mostRecentRequestData()['topics']).toEqual([{
        _type: 'scout.Topic',
        name: 'aaa',
        lastNotifications: [
          {_type: 'scout.UiNotification', id: '1', creationTime: '2023-09-16 21:44:13.000', nodeId: 'node1'}
        ]
      }, {
        _type: 'scout.Topic',
        name: 'bbb'
      }]);

      let response2 = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '4',
          topic: 'bbb',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 21:44:13.000'),
          message: {}
        }, {
          id: '5',
          topic: 'bbb',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 21:44:50.000'),
          message: {}
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response2));
      expect(mostRecentRequestData()['topics']).toEqual([{
        _type: 'scout.Topic',
        name: 'aaa', lastNotifications: [{
          _type: 'scout.UiNotification', id: '1', creationTime: '2023-09-16 21:44:13.000', nodeId: 'node1'
        }]
      }, {
        _type: 'scout.Topic',
        name: 'bbb',
        lastNotifications: [{
          _type: 'scout.UiNotification', id: '5', creationTime: '2023-09-16 21:44:50.000', nodeId: 'node1'
        }]
      }]);

      let response3 = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '7',
          topic: 'bbb',
          nodeId: 'node2',
          creationTime: dates.parseJsonDate('2023-09-16 21:45:02.000'),
          message: {}
        }, {
          id: '8',
          topic: 'bbb',
          nodeId: 'node2',
          creationTime: dates.parseJsonDate('2023-09-16 21:46:10.000'),
          message: {}
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response3));
      expect(mostRecentRequestData()['topics']).toEqual([{
        _type: 'scout.Topic',
        name: 'aaa', lastNotifications: [{
          _type: 'scout.UiNotification', id: '1', creationTime: '2023-09-16 21:44:13.000', nodeId: 'node1'
        }]
      }, {
        _type: 'scout.Topic',
        name: 'bbb',
        lastNotifications: [{
          _type: 'scout.UiNotification', id: '5', creationTime: '2023-09-16 21:44:50.000', nodeId: 'node1'
        }, {
          _type: 'scout.UiNotification', id: '8', creationTime: '2023-09-16 21:46:10.000', nodeId: 'node2'
        }]
      }]);
    });

    it('stores the notifications in a history sorted by creation time and grouped by node', async () => {
      uiNotifications.subscribe('aaa', () => undefined);
      let poller = pollers().get('main');
      expect(poller.notifications.get('aaa').get('node1')).toBeUndefined();

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '1',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 21:44:50.000'),
          message: {}
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response));
      expect(poller.notifications.get('aaa').get('node1').length).toBe(1);
      expect(poller.notifications.get('aaa').get('node1')[0].id).toBe('1');

      let response2 = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '2',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 21:43:50.000'),
          message: {}
        }, {
          id: '3',
          topic: 'aaa',
          nodeId: 'node2',
          creationTime: dates.parseJsonDate('2023-09-16 22:10:00.000'),
          message: {}
        }, {
          id: '4',
          topic: 'aaa',
          nodeId: 'node2',
          creationTime: dates.parseJsonDate('2023-09-16 22:09:00.000'),
          message: {}
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response2));
      expect(poller.notifications.get('aaa').get('node1').length).toBe(2);
      expect(poller.notifications.get('aaa').get('node1')[0].id).toBe('2');
      expect(poller.notifications.get('aaa').get('node1')[1].id).toBe('1'); // 1 is newer
      expect(poller.notifications.get('aaa').get('node2').length).toBe(2);
      expect(poller.notifications.get('aaa').get('node2')[0].id).toBe('4');
      expect(poller.notifications.get('aaa').get('node2')[1].id).toBe('3'); // 3 is newer
    });

    it('restrains the size of the notification history', async () => {
      uiNotifications.subscribe('aaa', () => undefined);
      let poller = pollers().get('main');
      expect(poller.notifications.get('aaa').get('node1')).toBeUndefined();

      let response = scout.create(UiNotificationResponse, {
        notifications: (createNotifications(1, UiNotificationPoller.HISTORY_COUNT + 5))
      });
      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response));
      expect(poller.notifications.get('aaa').get('node1').length).toBe(UiNotificationPoller.HISTORY_COUNT);
      expect(poller.notifications.get('aaa').get('node1')[0].id).toBe('6');
      expect(poller.notifications.get('aaa').get('node1')[9].id).toBe('15');

      response = scout.create(UiNotificationResponse, {
        notifications: (createNotifications(UiNotificationPoller.HISTORY_COUNT + 6, 3))
      });
      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response));
      expect(poller.notifications.get('aaa').get('node1').length).toBe(UiNotificationPoller.HISTORY_COUNT);
      expect(poller.notifications.get('aaa').get('node1')[0].id).toBe('9');
      expect(poller.notifications.get('aaa').get('node1')[9].id).toBe('18');
    });

    function createNotifications(start: number, count: number): UiNotificationDo[] {
      let notifications = [];
      for (let i = start; i < start + count; i++) {
        notifications.push(scout.create(UiNotificationDo, {
          id: i + '',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: new Date(),
          message: {
            id: i
          } as JsonObject
        }));
      }
      return notifications;
    }
  });

  describe('unsubscribe', () => {
    it('stops the poller if the last topic is unsubscribed', () => {
      expect(pollers().size).toBe(0);

      let aaaHandler = () => undefined;
      uiNotifications.subscribe('aaa', aaaHandler);
      expect(pollers().size).toBe(1);
      expect(jasmine.Ajax.requests.count()).toBe(1);

      let poller = pollers().get('main');
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);

      let bbbHandler = () => undefined;
      uiNotifications.subscribe('bbb', bbbHandler);
      expect(pollers().size).toBe(1); // still 1
      expect(jasmine.Ajax.requests.count()).toBe(2); // Existing request is canceled and a new one started

      uiNotifications.unsubscribe('aaa', aaaHandler);
      expect(pollers().size).toBe(1); // still 1
      expect(jasmine.Ajax.requests.count()).toBe(3); // Existing request is canceled and a new one started

      uiNotifications.unsubscribe('bbb', bbbHandler);
      expect(pollers().size).toBe(0);
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);
      expect(jasmine.Ajax.requests.count()).toBe(3); // No new poll request must be started

      uiNotifications.unsubscribe('bbb', bbbHandler); // should not fail if already unsubscribed
    });

    it('stops the poller even if "one" was used to subscribe', () => {
      expect(pollers().size).toBe(0);

      let aaaHandler = () => undefined;
      uiNotifications.subscribeOne('aaa', aaaHandler);
      let poller = pollers().values().next().value;
      expect(pollers().size).toBe(1);
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);

      uiNotifications.unsubscribe('aaa', aaaHandler);
      expect(pollers().size).toBe(0);
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);
      expect(jasmine.Ajax.requests.count()).toBe(1); // No new poll request must be started
    });

    it('stops the poller even if unsubscribe was called right after subscriptionStart', async () => {
      expect(pollers().size).toBe(0);

      let aaaHandler = () => undefined;
      uiNotifications.subscribe('aaa', aaaHandler);
      let poller = pollers().values().next().value;
      expect(pollers().size).toBe(1);
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 21:44:13.000'),
          subscriptionStart: true
        }]
      });
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 200,
        responseText: dataObjects.stringify(response)
      });

      // Execute UiNotificationPoller._onSuccess handler which schedules a new poll request but don't execute scheduled poll yet (setTimeout / sleep would do that)
      await Promise.resolve().then();
      uiNotifications.unsubscribe('aaa', aaaHandler);
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);
      expect(pollers().size).toBe(0);
      expect(jasmine.Ajax.requests.count()).toBe(1); // No new poll request must be started
    });

    it('unregisters the topics in the poller to not send them as data anymore', () => {
      let aaaHandler = () => undefined;
      uiNotifications.subscribe('aaa', aaaHandler);

      let poller = pollers().get('main');
      expect(Array.from(poller.topics)).toEqual(['aaa']);
      expect(mostRecentRequestData()['topics']).toEqual([{_type: 'scout.Topic', name: 'aaa'}]);

      let bbbHandler = () => undefined;
      uiNotifications.subscribe('bbb', bbbHandler);
      expect(Array.from(poller.topics)).toEqual(['aaa', 'bbb']);
      expect(mostRecentRequestData()['topics']).toEqual([{_type: 'scout.Topic', name: 'aaa'}, {_type: 'scout.Topic', name: 'bbb'}]);

      uiNotifications.unsubscribe('bbb', bbbHandler);
      expect(Array.from(poller.topics)).toEqual(['aaa']);
      expect(mostRecentRequestData()['topics']).toEqual([{_type: 'scout.Topic', name: 'aaa'}]);

      uiNotifications.unsubscribe('aaa', aaaHandler);
      expect(Array.from(poller.topics)).toEqual([]);
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);
    });

    it('removes the notifications from the history', async () => {
      let aaaHandler = () => undefined;
      uiNotifications.subscribe('aaa', aaaHandler);
      let bbbHandler = () => undefined;
      uiNotifications.subscribe('bbb', bbbHandler);

      let poller = pollers().get('main');
      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '1',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 20:41:50.000'),
          message: {}
        }, {
          id: '2',
          topic: 'aaa',
          nodeId: 'node2',
          creationTime: dates.parseJsonDate('2023-09-16 20:42:00.000'),
          message: {}
        }, {
          id: '3',
          topic: 'aaa',
          nodeId: 'node2',
          creationTime: dates.parseJsonDate('2023-09-16 22:00:00.000'),
          message: {}
        }, {
          id: '4',
          topic: 'bbb',
          nodeId: 'node2',
          creationTime: dates.parseJsonDate('2023-09-16 22:00:00.000'),
          message: {}
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(dataObjects.stringify(response));
      expect(poller.notifications.get('aaa').get('node1').length).toBe(1);
      expect(poller.notifications.get('aaa').get('node1')[0].id).toBe('1');
      expect(poller.notifications.get('aaa').get('node2').length).toBe(2);
      expect(poller.notifications.get('aaa').get('node2')[0].id).toBe('2');
      expect(poller.notifications.get('aaa').get('node2')[1].id).toBe('3');
      expect(poller.notifications.get('bbb').get('node2').length).toBe(1);
      expect(poller.notifications.get('bbb').get('node2')[0].id).toBe('4');

      uiNotifications.unsubscribe('aaa', aaaHandler);
      expect(poller.notifications.get('aaa')).toBeUndefined();
      expect(poller.notifications.get('bbb').get('node2').length).toBe(1);

      uiNotifications.unsubscribe('bbb', bbbHandler);
      expect(poller.notifications.get('bbb')).toBeUndefined();
      expect(poller.notifications.size).toBe(0);
    });
  });

  describe('one', () => {
    it('subscribes for one notification and automatically unsubscribes once it arrives', async () => {
      let receivedMsg: DoEntity;
      uiNotifications.subscribeOne('aaa', event => {
        receivedMsg = event.message;
      });
      expect(pollers().size).toBe(1);
      const poller = pollers().values().next().value;
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '1',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: new Date(),
          message: {
            a: 'aaa'
          } as JsonObject
        }]
      });
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 200,
        responseText: dataObjects.stringify(response)
      });

      await sleep(1);
      expect(receivedMsg['a']).toBe('aaa');
      expect(pollers().size).toBe(0);
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);
    });
  });

  describe('poller', () => {
    beforeEach(() => {
      jasmine.clock().install();
      // Don't wait for time-consuming sleep()s in real time
      jasmine.clock().autoTick();
    });

    it('does create a not-cancellable call', () => {
      uiNotifications.subscribe('aaa', event => undefined);
      let poller = pollers().get('main');
      expect(poller._call.ajaxOptions.cancellable).toBeFalse();
    });

    it('automatically restarts on connection error', async () => {
      uiNotifications.subscribe('aaa', () => undefined);
      let poller = pollers().get('main');
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 503
      });
      await sleep(1);
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);

      await sleep(UiNotificationPoller.CONNECTION_ERROR_RETRY_INTERVALS[0] + 1000);
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);
    });

    it('automatically restarts on polling response error', async () => {
      uiNotifications.subscribe('aaa', () => undefined);

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: '2023-09-16 21:44:13.000',
          subscriptionStart: true
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(JSON.stringify(response.toPojo()));

      // Subscription was successful, start polling
      let poller = pollers().get('main');
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 500
      });
      await poller.when('propertyChange:status');
      expect(poller.status).toBe(BackgroundJobPollingStatus.FAILURE);

      await poller.when('propertyChange:status'); // will be resolved after UiNotificationPoller.RESPONSE_ERROR_RETRY_INTERVAL
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);
    });

    it('automatically restarts on empty polling response', async () => {
      uiNotifications.subscribe('aaa', () => undefined);

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: '2023-09-16 21:44:13.000',
          subscriptionStart: true
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(JSON.stringify(response.toPojo()));

      // Subscription was successful; wait for the next poll request to actually be sent.
      let poller = pollers().get('main');
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 200
        // no response text
      });
      await poller.when('propertyChange:status');
      expect(poller.status).toBe(BackgroundJobPollingStatus.FAILURE);

      await poller.when('propertyChange:status'); // will be resolved after UiNotificationPoller.RESPONSE_ERROR_RETRY_INTERVAL
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);
    });

    it('automatically restarts if subscription fails and other topics are subscribed', async () => {
      uiNotifications.subscribe('aaa', () => undefined);

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: '2023-09-16 21:44:13.000',
          subscriptionStart: true
        }]
      });
      await respondToMostRecentRequestAndWaitForNext(JSON.stringify(response.toPojo()));

      let subscribePromise = uiNotifications.subscribe('bbb', () => undefined);
      let poller = pollers().get('main');
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 500
      });
      await expectAsync(subscribePromise).toBeRejected();

      // UiNotificationSystem.unsubscribe triggers a restart of the poller after the error, so it is already running again
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);

      await sleep(UiNotificationPoller.RESPONSE_ERROR_RETRY_INTERVAL + 1000);
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);
    });

    it('does not restart if subscription fails and no other topics are subscribed', async () => {
      let subscribePromise = uiNotifications.subscribe('aaa', () => undefined);
      let poller = pollers().get('main');
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 500
      });
      await expectAsync(subscribePromise).toBeRejected();
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);

      await sleep(UiNotificationPoller.RESPONSE_ERROR_RETRY_INTERVAL + 1000);
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);
    });

    it('does not restart if operation is not allowed', async () => {
      let subscribePromise = uiNotifications.subscribe('aaa', () => undefined);
      let poller = pollers().get('main');
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 403
      });
      await poller.when('propertyChange:status');
      await expectAsync(subscribePromise).toBeRejected();
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);

      await sleep(UiNotificationPoller.RESPONSE_ERROR_RETRY_INTERVAL + 1000);
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED); // still stopped
    });

    it('does not restart on session timeout', async () => {
      uiNotifications.subscribe('aaa', () => undefined);
      let poller = pollers().get('main');
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 200,
        responseText: JSON.stringify({error: {code: Session.JsonResponseError.SESSION_TIMEOUT}})
      });
      await poller.when('propertyChange:status');
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);

      await sleep(UiNotificationPoller.RESPONSE_ERROR_RETRY_INTERVAL + 1000);
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED); // still stopped
    });

    it('does not process any notification if stopped right before notification arrives', async () => {
      let receivedEvent;
      uiNotifications.subscribe('aaa', event => {
        receivedEvent = event;
      });
      let poller = pollers().get('main');

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 21:44:13.000')
        }]
      });
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 200,
        responseText: dataObjects.stringify(response)
      });

      poller.stop();
      await expectAsync(poller._call.pendingCall).toBeResolved();
      jasmine.clock().tick(1);
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);
      expect(receivedEvent).toBeUndefined();
    });

    it('does not process any notification if restarted right before notification arrives', async () => {
      let receivedEvent;
      uiNotifications.subscribe('aaa', event => {
        receivedEvent = event;
      });
      let poller = pollers().get('main');

      let response = scout.create(UiNotificationResponse, {
        notifications: [{
          id: '100',
          topic: 'aaa',
          nodeId: 'node1',
          creationTime: dates.parseJsonDate('2023-09-16 21:44:13.000')
        }]
      });
      expect(jasmine.Ajax.requests.count()).toBe(1);
      const firstRequest = jasmine.Ajax.requests.mostRecent();
      firstRequest.respondWith({
        status: 200,
        responseText: dataObjects.stringify(response)
      });

      const firstCall = poller._call;
      poller.restart();
      await expectAsync(firstCall.pendingCall).toBeResolved();
      jasmine.clock().tick(1);
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);
      expect(receivedEvent).toBeUndefined();

      expect(jasmine.Ajax.requests.count()).toBe(2);
      const secondRequest = jasmine.Ajax.requests.mostRecent();
      secondRequest.respondWith({
        status: 200,
        responseText: dataObjects.stringify(response)
      });
      expect(secondRequest).not.toBe(firstRequest);
      const secondUiNotificationRequest = dataObjects.deserialize(secondRequest.data(), UiNotificationRequest);
      expect(secondUiNotificationRequest.topics?.length).toBe(1);
      expect(secondUiNotificationRequest.topics[0].name).toBe('aaa');
      expect(secondUiNotificationRequest.topics[0].lastNotifications).toBeUndefined();

      await expectAsync(poller._call.pendingCall).toBeResolved();
      jasmine.clock().tick(1);
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);
      expect(receivedEvent).toBeDefined();

      expect(jasmine.Ajax.requests.count()).toBe(3);
      const thirdRequest = jasmine.Ajax.requests.mostRecent();
      thirdRequest.respondWith({
        status: 200,
        responseText: dataObjects.stringify(response)
      });
      expect(thirdRequest).not.toBe(secondRequest);
      const thirdUiNotificationRequest = dataObjects.deserialize(thirdRequest.data(), UiNotificationRequest);
      expect(thirdUiNotificationRequest.topics?.length).toBe(1);
      expect(thirdUiNotificationRequest.topics[0].name).toBe('aaa');
      expect(thirdUiNotificationRequest.topics[0].lastNotifications).toBeDefined();
    });
  });

  describe('tearDown', () => {
    it('stops every poller', () => {
      uiNotifications.subscribe('aaa', () => undefined);
      let poller = pollers().get('main');
      expect(poller.status).toBe(BackgroundJobPollingStatus.RUNNING);

      uiNotifications.subscribe('bbb', () => undefined, 'sys2');
      let poller2 = pollers().get('sys2');
      expect(poller2.status).toBe(BackgroundJobPollingStatus.RUNNING);

      uiNotifications.tearDown();
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);
      expect(poller2.status).toBe(BackgroundJobPollingStatus.STOPPED);
    });

    it('stops every poller even if tearDown was called during retries', () => {
      jasmine.clock().install();
      jasmine.clock().autoTick();
      uiNotifications.subscribe('aaa', () => undefined);
      let poller = pollers().get('main');
      jasmine.Ajax.requests.mostRecent().respondWith({
        status: 503
      });

      jasmine.clock().tick(UiNotificationPoller.CONNECTION_ERROR_RETRY_INTERVALS[0] + 50);
      uiNotifications.tearDown();

      // Assert UiNotificationPoller._onError handled abort case correctly and did not change state to FAILURE
      jasmine.clock().tick(1);
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);

      // Assert UiNotificationPoller._onError did not schedule poll again
      jasmine.clock().tick(UiNotificationPoller.RESPONSE_ERROR_RETRY_INTERVAL);
      expect(poller.status).toBe(BackgroundJobPollingStatus.STOPPED);
    });
  });

  class SpecUiNotificationPoller extends UiNotificationPoller {
    declare _call: AjaxCall;
  }
});
