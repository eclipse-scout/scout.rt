var __esDecorate = (this && this.__esDecorate) || function (ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
    function accept(f) { if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected"); return f; }
    var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
    var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
    var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
    var _, done = false;
    for (var i = decorators.length - 1; i >= 0; i--) {
        var context = {};
        for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
        for (var p in contextIn.access) context.access[p] = contextIn.access[p];
        context.addInitializer = function (f) { if (done) throw new TypeError("Cannot add initializers after decoration has completed"); extraInitializers.push(accept(f || null)); };
        var result = (0, decorators[i])(kind === "accessor" ? { get: descriptor.get, set: descriptor.set } : descriptor[key], context);
        if (kind === "accessor") {
            if (result === void 0) continue;
            if (result === null || typeof result !== "object") throw new TypeError("Object expected");
            if (_ = accept(result.get)) descriptor.get = _;
            if (_ = accept(result.set)) descriptor.set = _;
            if (_ = accept(result.init)) initializers.unshift(_);
        }
        else if (_ = accept(result)) {
            if (kind === "field") initializers.unshift(_);
            else descriptor[key] = _;
        }
    }
    if (target) Object.defineProperty(target, contextIn.name, descriptor);
    done = true;
};
var __runInitializers = (this && this.__runInitializers) || function (thisArg, initializers, value) {
    var useValue = arguments.length > 2;
    for (var i = 0; i < initializers.length; i++) {
        value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
    }
    return useValue ? value : void 0;
};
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
import { BaseDoEntity, ObjectFactory, typeName } from '../../../eclipse-scout-core/src';
let Test2Do = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "libDo": "ns.LibDo", "lib2Do": "ns.Lib2Do" }); }), typeName('test.Test2')];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseDoEntity;
    var Test2Do = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            Test2Do = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
        libDo; // reference to external DO in namespace 'ns' with alias
        lib2Do; // reference to external DO in namespace 'ns' without alias
    };
    return Test2Do = _classThis;
})();
export { Test2Do };
ObjectFactory.get().registerNamespace('test', {}); // declares namespace for current module
let TestSpecialTypesDo = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "arrUnknown": { objectType: Array, typeArgs: [null] }, "arrUnion": { objectType: Array, typeArgs: [null] }, "rec": { objectType: "Record", typeArgs: [String, null] } }); }), typeName('test.TestSpecialTypes')];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseDoEntity;
    var TestSpecialTypesDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            TestSpecialTypesDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
        arrUnknown;
        arrUnion;
        rec;
    };
    return TestSpecialTypesDo = _classThis;
})();
export { TestSpecialTypesDo };
let AbstractTestDo = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "abstractProp": String }); })];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseDoEntity;
    var AbstractTestDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            AbstractTestDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
        abstractProp;
    };
    return AbstractTestDo = _classThis;
})();
export { AbstractTestDo };
let DerivedFromAbstractDo = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "derivedProp": Number }); }), typeName('test.DerivedFromAbstract')];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = AbstractTestDo;
    var DerivedFromAbstractDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            DerivedFromAbstractDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
        derivedProp;
    };
    return DerivedFromAbstractDo = _classThis;
})();
export { DerivedFromAbstractDo };
export var ImportedStringEnum;
(function (ImportedStringEnum) {
    ImportedStringEnum["A"] = "a";
    ImportedStringEnum["B"] = "b";
})(ImportedStringEnum || (ImportedStringEnum = {}));
export const IMPORTED_TYPE_NAME = 'test.ImportedTypeName';
export const TYPE_NAMES = {
    NESTED: 'test.NestedTypeName'
};
import "lib";
window["scout"]["DataObjectInventory"].get().add(Test2Do, "test.Test2", "test.Test2Do");
window["scout"]["DataObjectInventory"].get().add(TestSpecialTypesDo, "test.TestSpecialTypes", "test.TestSpecialTypesDo");
window["scout"]["DataObjectInventory"].get().add(DerivedFromAbstractDo, "test.DerivedFromAbstract", "test.DerivedFromAbstractDo");
