/*
 * Copyright (c) 2010, 2026 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * AI Disclosure: This file was partially AI-generated.
 * The AI-generated portions are made available under CC0-1.0
 * and not subject to the project's licence.
 *
 * SPDX-License-Identifier: EPL-2.0 and CC0-1.0
 */
import {ajax, AjaxCall, AjaxError, ErrorHandler, ErrorInfo, ObjectFactory, System, systems} from '../../src';
import {JasmineScoutUtil, SystemsMock} from '../../src/testing';

describe('AjaxCall', () => {

  let systemsMapOrig: Map<string, System>;

  beforeAll(() => {
    systemsMapOrig = new Map(systems._systemsMap);
    // unregister mock installed by JasmineScout
    SystemsMock.unregister();
  });

  afterAll(() => {
    // re-register mock
    SystemsMock.register();
    systems._systemsMap = systemsMapOrig;
  });

  beforeEach(() => {
    ObjectFactory.get().register(AjaxCall, () => new SpecAjaxCall());
    jasmine.Ajax.install();
  });

  afterEach(() => {
    systems._systemsMap.clear();
    ObjectFactory.get().unregister(AjaxCall);
    jasmine.Ajax.uninstall();
  });

  describe('request id header', () => {

    it('is added if the request targets a cancellable system', () => {
      ajax.get('api/foo');

      const requests = jasmine.Ajax.requests.filter(/^api\/foo/);
      expect(requests.length).toBe(1);

      const request = requests[0];
      expect(request.requestHeaders['X-ScoutRequestId']).toBeTruthy();
    });

    it('is added if the request targets a cancellable system other than the main system', () => {
      systems.getOrCreate('test', 'test-api');
      ajax.get('test-api/foo');

      const requests = jasmine.Ajax.requests.filter(/^test-api\/foo/);
      expect(requests.length).toBe(1);

      const request = requests[0];
      expect(request.requestHeaders['X-ScoutRequestId']).toBeTruthy();
    });

    it('is not added if the request targets a system that is not cancellable', () => {
      systems.getOrCreate('test', {baseUrl: 'test-api', cancellable: false});
      ajax.get('test-api/foo');

      const requests = jasmine.Ajax.requests.filter(/^test-api\/foo/);
      expect(requests.length).toBe(1);

      const request = requests[0];
      expect(request.requestHeaders['X-ScoutRequestId']).toBeUndefined();
    });

    it('is not added if the request does not target a system', () => {
      systems.getOrCreate('test', 'test-api');
      ajax.get('other-api/foo');

      const requests = jasmine.Ajax.requests.filter(/^other-api\/foo/);
      expect(requests.length).toBe(1);

      const request = requests[0];
      expect(request.requestHeaders['X-ScoutRequestId']).toBeUndefined();
    });

    it('keeps other headers', () => {
      ajax.get('api/foo', {headers: {foo: 'bar'}});

      const requests = jasmine.Ajax.requests.filter(/^api\/foo/);
      expect(requests.length).toBe(1);

      const request = requests[0];
      expect(request.requestHeaders['foo']).toBe('bar');
    });

    it('does not modify the ajax options of the call', () => {
      const call1 = ajax.createCall({url: 'api/foo', method: 'GET'});
      call1.call();
      expect(call1.ajaxOptions.headers).toBeUndefined();

      const call2 = ajax.createCall({
        url: 'api/foo',
        method: 'GET',
        headers: {foo: 'bar'}
      });
      call2.call();
      expect(call2.ajaxOptions.headers).toEqual({foo: 'bar'});
    });

    it('is unique for each request', () => {
      ajax.get('api/foo');
      ajax.get('api/foo');

      const requests = jasmine.Ajax.requests.filter(/^api\/foo/);
      expect(requests.length).toBe(2);

      const [request1, request2] = requests;
      expect(request1.requestHeaders['X-ScoutRequestId']).toBeTruthy();
      expect(request2.requestHeaders['X-ScoutRequestId']).toBeTruthy();
      expect(request1.requestHeaders['X-ScoutRequestId']).not.toEqual(request2.requestHeaders['X-ScoutRequestId']);
    });
  });

  describe('abort', () => {

    it('aborts the request and sends a cancellation request if the request targets a cancellable system', () => {
      spyOn(ajax, 'putJson').and.callThrough();
      const call = ajax.createCall({url: 'api/foo', method: 'GET'});
      call.call();
      spyOn(call.xhr, 'abort').and.callThrough();

      const [request] = jasmine.Ajax.requests.filter(/^api\/foo/);
      const requestId = request.requestHeaders['X-ScoutRequestId'];

      call.abort();

      expect(call.xhr.abort).toHaveBeenCalledOnceWith();
      expect(ajax.putJson).toHaveBeenCalledOnceWith(`api/cancellation/${encodeURIComponent(requestId)}`, null, null, {retryIntervals: [100, 500, 500, 500], registerInAbortableContext: false});
    });

    it('sends the cancellation request to the base url of the system the request targets', () => {
      spyOn(ajax, 'putJson').and.callThrough();
      systems.getOrCreate('test', 'test-api');
      const call = ajax.createCall({url: 'test-api/foo', method: 'GET'});
      call.call();
      spyOn(call.xhr, 'abort').and.callThrough();

      const [request] = jasmine.Ajax.requests.filter(/^test-api\/foo/);
      const requestId = request.requestHeaders['X-ScoutRequestId'];

      call.abort();

      expect(call.xhr.abort).toHaveBeenCalledOnceWith();
      expect(ajax.putJson).toHaveBeenCalledOnceWith(`test-api/cancellation/${encodeURIComponent(requestId)}`, null, null, {retryIntervals: [100, 500, 500, 500], registerInAbortableContext: false});
    });

    it('encodes the request id in the cancellation url', () => {
      spyOn(ajax, 'putJson').and.callThrough();
      const call = ajax.createCall({url: 'api/foo', method: 'GET'}) as SpecAjaxCall;
      spyOn(call, '_createRequestId').and.returnValue('a;b;c');
      call.call();
      spyOn(call.xhr, 'abort').and.callThrough();

      call.abort();

      expect(call.xhr.abort).toHaveBeenCalledOnceWith();
      expect(ajax.putJson).toHaveBeenCalledOnceWith('api/cancellation/a%3Bb%3Bc', null, null, {retryIntervals: [100, 500, 500, 500], registerInAbortableContext: false});
    });

    it('sends a cancellation request if the jqXHR is aborted directly', async () => {
      spyOn(ajax, 'putJson').and.callThrough();
      const call = ajax.createCall({url: 'api/foo', method: 'GET'});
      const promise = call.call();

      const [request] = jasmine.Ajax.requests.filter(/^api\/foo/);
      const requestId = request.requestHeaders['X-ScoutRequestId'];

      call.xhr.abort();

      expect(ajax.putJson).toHaveBeenCalledOnceWith(`api/cancellation/${encodeURIComponent(requestId)}`, null, null, {retryIntervals: [100, 500, 500, 500], registerInAbortableContext: false});

      try {
        await promise;
      } catch {
        // nop
      }
    });

    it('does not send a cancellation request if the system is not cancellable', () => {
      systems.getOrCreate(System.MAIN_SYSTEM, {cancellable: false});
      spyOn(ajax, 'putJson').and.callThrough();
      const call = ajax.createCall({url: 'api/foo', method: 'GET'});
      call.call();
      spyOn(call.xhr, 'abort').and.callThrough();

      call.abort();

      expect(call.xhr.abort).toHaveBeenCalledOnceWith();
      expect(ajax.putJson).not.toHaveBeenCalled();
    });

    it('does not send a cancellation request if the request does not target a system', () => {
      spyOn(ajax, 'putJson').and.callThrough();
      systems.getOrCreate('test', 'test-api');
      const call = ajax.createCall({url: 'other-api/foo', method: 'GET'});
      call.call();
      spyOn(call.xhr, 'abort').and.callThrough();

      call.abort();

      expect(call.xhr.abort).toHaveBeenCalledOnceWith();
      expect(ajax.putJson).not.toHaveBeenCalled();
    });

    it('does not send a cancellation request if the request is already completed', async () => {
      spyOn(ajax, 'putJson').and.callThrough();
      JasmineScoutUtil.mockRestCall('api/foo', {});
      const call = ajax.createCall({url: 'api/foo', method: 'GET'});

      await expectAsync(call.call()).toBeResolvedTo({});
      expect(call.xhr.state()).toBe('resolved');

      call.abort();

      expect(ajax.putJson).not.toHaveBeenCalled();
    });

    it('does not send a cancellation request if the request has already failed', async () => {
      spyOn(ajax, 'putJson').and.callThrough();
      jasmine.Ajax.stubRequest(/^api\/foo/).andReturn({status: 500});
      const call = ajax.createCall({url: 'api/foo', method: 'GET'});
      const promise = call.call();

      try {
        await promise;
      } catch {
        // nop
      }
      expect(call.xhr.state()).toBe('rejected');

      call.abort();

      expect(ajax.putJson).not.toHaveBeenCalled();
    });

    it('does not send a cancellation request if a cancellation request is aborted', () => {
      spyOn(ajax, 'putJson').and.callThrough();
      const call = ajax.createCall({url: 'api/cancellation/123', method: 'PUT'});
      call.call();
      spyOn(call.xhr, 'abort').and.callThrough();

      call.abort();

      expect(call.xhr.abort).toHaveBeenCalledOnceWith();
      expect(ajax.putJson).not.toHaveBeenCalled();
    });

    it('handles a failing cancellation request with an ErrorHandler that does not display the error', async () => {
      const ajaxSpy = spyOn(ajax, 'putJson').and.callThrough();
      const errorHandlerSpy = spyOn(ErrorHandler.prototype, 'handle').and.returnValue(Promise.resolve({} as ErrorInfo));
      const call = ajax.createCall({url: 'api/foo', method: 'GET'});
      // noinspection ES6MissingAwait
      call.call();
      spyOn(call.xhr, 'abort').and.callThrough();

      const [request] = jasmine.Ajax.requests.filter(/^api\/foo/);
      const requestId = request.requestHeaders['X-ScoutRequestId'];

      jasmine.Ajax.stubRequest(`api/cancellation/${encodeURIComponent(requestId)}`).andReturn({status: 500});

      call.abort();

      expect(call.xhr.abort).toHaveBeenCalledOnceWith();
      expect(ajax.putJson).toHaveBeenCalledOnceWith(`api/cancellation/${encodeURIComponent(requestId)}`, null, null, {retryIntervals: [100, 500, 500, 500], registerInAbortableContext: false});

      try {
        await ajaxSpy.calls.mostRecent().returnValue;
      } catch {
        // nop
      }

      expect(errorHandlerSpy).toHaveBeenCalledOnceWith(jasmine.any(AjaxError));
      const errorHandler = errorHandlerSpy.calls.mostRecent().object as ErrorHandler;
      expect(errorHandler.displayError).toBeFalse();
      expect(errorHandler.sendError).toBeTrue();
    });

    it('does not handle an error if the cancellation request succeeds', async () => {
      const ajaxSpy = spyOn(ajax, 'putJson').and.callThrough();
      const errorHandlerSpy = spyOn(ErrorHandler.prototype, 'handle').and.returnValue(Promise.resolve({} as ErrorInfo));
      const call = ajax.createCall({url: 'api/foo', method: 'GET'});
      // noinspection ES6MissingAwait
      call.call();
      spyOn(call.xhr, 'abort').and.callThrough();

      const [request] = jasmine.Ajax.requests.filter(/^api\/foo/);
      const requestId = request.requestHeaders['X-ScoutRequestId'];

      JasmineScoutUtil.mockRestCall(`api/cancellation/${encodeURIComponent(requestId)}`, {});

      call.abort();

      expect(call.xhr.abort).toHaveBeenCalledOnceWith();
      expect(ajax.putJson).toHaveBeenCalledOnceWith(`api/cancellation/${encodeURIComponent(requestId)}`, null, null, {retryIntervals: [100, 500, 500, 500], registerInAbortableContext: false});

      await ajaxSpy.calls.mostRecent().returnValue;

      expect(errorHandlerSpy).not.toHaveBeenCalled();
    });
  });

  class SpecAjaxCall extends AjaxCall {

    override _createRequestId(): string {
      return super._createRequestId();
    }
  }
});
