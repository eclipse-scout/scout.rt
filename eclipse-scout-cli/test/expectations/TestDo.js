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
/* eslint-disable */
import { BaseDoEntity, typeName } from '../../../eclipse-scout-core/src';
import { IMPORTED_TYPE_NAME, Test2Do, TYPE_NAMES } from './Test2Do'; // reference to class in own module
import { BuiltDo } from 'libbuilt'; // reference to a built module (declaration files only)
import { LibDo as RenamedLibDo } from 'lib';
let TestDo = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "num": Number, "id": String, "bool": Boolean, "arr1": { objectType: Array, typeArgs: [String] }, "arr2": { objectType: Array, typeArgs: [{ objectType: Array, typeArgs: [Number] }] }, "stringLiteralType": String, "secondInSameFileDo": { objectType: "test.SecondInSameFileDo", typeArgs: [{ objectType: Array, typeArgs: [Boolean] }] }, "set": { objectType: Set, typeArgs: [String] }, "map": { objectType: Map, typeArgs: [String, Number] }, "ifcType": "test.DoInterface", "initNum": Number, "initNegativeNum": Number, "initString": String, "initTemplate": String, "initBool": Boolean, "initSet": { objectType: Set, typeArgs: [String] }, "initMap": { objectType: Map, typeArgs: [String, { objectType: Array, typeArgs: [Number] }] }, "initDate": Date, "initDo": "test.Test2Do", "initGenericDo": { objectType: "test.SecondInSameFileDo", typeArgs: [Boolean] }, "initArr": { objectType: Array, typeArgs: [Number] }, "initMixedArr": { objectType: Array, typeArgs: [null] }, "initEmptyArr": { objectType: Array, typeArgs: [null] }, "initAs": { objectType: Array, typeArgs: [String] }, "initTypePrecedence": String }); }), typeName('test.Test')];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseDoEntity;
    var TestDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            TestDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
        num;
        id;
        bool;
        arr1;
        arr2;
        stringLiteralType;
        secondInSameFileDo;
        set;
        map;
        noType;
        anyType;
        unknownType;
        voidType;
        ifcType;
        unionType;
        intersectionType;
        initNum = 10;
        initNegativeNum = -1.5;
        initString = 'abc';
        initTemplate = `abc`;
        initBool = false;
        initSet = new Set();
        initMap = new Map();
        initDate = new Date();
        initDo = new Test2Do();
        initGenericDo = new SecondInSameFileDo();
        initArr = [1, 2];
        initMixedArr = [1, 'a'];
        initEmptyArr = [];
        initAs = [];
        initTypePrecedence = null;
        initNull = null;
        static ignoredBecauseStatic;
        ignoredBecauseProtected;
        _ignoredBecauseProtectedLike;
        $ignoredBecauseJQueryLike;
    };
    return TestDo = _classThis;
})();
export { TestDo };
export const SECOND_TYPE_NAME = 'test.SecondInSameFile';
export const UNRELATED_CONSTANT = 'test.Unrelated'; // declared between the type name constant and its usage
let SecondInSameFileDo = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "recordType": { objectType: "Record", typeArgs: [String, "test.Test2Do"] } }); }), typeName(SECOND_TYPE_NAME)];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseDoEntity;
    var SecondInSameFileDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            SecondInSameFileDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
        recordType;
    };
    return SecondInSameFileDo = _classThis;
})();
export { SecondInSameFileDo };
let ThirdInSameFileDo = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "num": Number }); }), typeName('test.ThirdInSameFile')];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseDoEntity;
    var ThirdInSameFileDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            ThirdInSameFileDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
        }
        num;
        static TYPE_NAME = 'test.ThirdInSameFile';
        static {
            __runInitializers(_classThis, _classExtraInitializers);
        }
    };
    return ThirdInSameFileDo = _classThis;
})();
export { ThirdInSameFileDo };
let WithGenericDoPropertyDo = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "items": { objectType: Array, typeArgs: ["test.ThirdInSameFileDo"] } }); }), typeName('test.WithGenericDoProperty')];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseDoEntity;
    var WithGenericDoPropertyDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            WithGenericDoPropertyDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
        items;
    };
    return WithGenericDoPropertyDo = _classThis;
})();
export { WithGenericDoPropertyDo };
let ImportedTypeNameDo = (() => {
    let _classDecorators = [typeName(IMPORTED_TYPE_NAME)];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseDoEntity;
    var ImportedTypeNameDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            ImportedTypeNameDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
    };
    return ImportedTypeNameDo = _classThis;
})();
export { ImportedTypeNameDo };
let NestedTypeNameDo = (() => {
    let _classDecorators = [typeName(TYPE_NAMES.NESTED)];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseDoEntity;
    var NestedTypeNameDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            NestedTypeNameDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
    };
    return NestedTypeNameDo = _classThis;
})();
export { NestedTypeNameDo };
var TypeNameEnum;
(function (TypeNameEnum) {
    TypeNameEnum["ENUM"] = "test.EnumTypeName";
})(TypeNameEnum || (TypeNameEnum = {}));
let EnumTypeNameDo = (() => {
    let _classDecorators = [typeName(TypeNameEnum.ENUM)];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseDoEntity;
    var EnumTypeNameDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            EnumTypeNameDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
    };
    return EnumTypeNameDo = _classThis;
})();
export { EnumTypeNameDo };
var StringEnum;
(function (StringEnum) {
    StringEnum["A"] = "a";
    StringEnum["B"] = "b";
})(StringEnum || (StringEnum = {}));
var NumericEnum;
(function (NumericEnum) {
    NumericEnum[NumericEnum["A"] = 0] = "A";
    NumericEnum[NumericEnum["B"] = 5] = "B";
    NumericEnum[NumericEnum["C"] = -1] = "C";
})(NumericEnum || (NumericEnum = {}));
var MixedEnum;
(function (MixedEnum) {
    MixedEnum[MixedEnum["A"] = 1] = "A";
    MixedEnum["B"] = "b";
})(MixedEnum || (MixedEnum = {}));
const ID_TYPE_NAME = 'test.IdType';
const Colors = { RED: 'red', BLUE: 'blue' };
class Permission {
    static Level = {
        NONE: 0,
        ALL: 100
    };
}
let TypeResolutionDo = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "defaultTypeParam": Date, "recursiveConstraint": { objectType: "test.Comparable", typeArgs: [null] }, "stringEnum": String, "numericEnum": Number, "importedEnum": String, "literalUnion": String, "importedLiteralUnion": String, "numberAlias": Number, "doAlias": "test.ThirdInSameFileDo", "importedDoAlias": "test.Test2Do", "doArrayAlias": { objectType: Array, typeArgs: ["test.ThirdInSameFileDo"] }, "recursiveAlias": { objectType: Array, typeArgs: [null] }, "nullable": Date, "optional": "test.ThirdInSameFileDo", "literalNumber": Number, "literalBoolean": Boolean, "readonlyArray": { objectType: Array, typeArgs: [String] }, "readonlyArrayType": { objectType: Array, typeArgs: [Number] }, "readonlySet": { objectType: Set, typeArgs: [String] }, "partial": "test.ThirdInSameFileDo", "parenthesized": { objectType: Array, typeArgs: [String] }, "literalArray": { objectType: Array, typeArgs: [String] }, "literalSet": { objectType: Set, typeArgs: [String] }, "globalFile": File, "idLike": { objectType: "test.SecondInSameFileDo", typeArgs: [String] }, "idLikeUnion": { objectType: "test.SecondInSameFileDo", typeArgs: [String] }, "idFromConstant": { objectType: "test.SecondInSameFileDo", typeArgs: [String] }, "typeofConstant": String, "enumObject": String, "staticEnumObject": Number, "builtEnum": String, "builtEnumObject": String, "builtStaticEnumObject": Number, "builtIdFromConstant": { objectType: "test.SecondInSameFileDo", typeArgs: [String] }, "builtDoAlias": "ns.LibDo", "renamedDo": "test.Test2Do", "renamedEnum": String, "renamedExternalDo": "ns.LibDo" }); }), typeName('test.TypeResolution')];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BaseDoEntity;
    var TypeResolutionDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            TypeResolutionDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
        unconstrainedTypeParam;
        defaultTypeParam;
        recursiveConstraint;
        stringEnum;
        numericEnum;
        mixedEnum;
        importedEnum;
        literalUnion;
        importedLiteralUnion;
        numberAlias;
        doAlias;
        importedDoAlias;
        doArrayAlias;
        genericAlias;
        recursiveAlias;
        mixedUnion;
        nullable;
        optional;
        literalNumber;
        literalBoolean;
        readonlyArray;
        readonlyArrayType;
        readonlySet;
        partial;
        parenthesized;
        literalArray;
        literalSet;
        promise;
        globalFile;
        idLike;
        idLikeUnion;
        idFromConstant;
        typeofConstant;
        enumObject;
        staticEnumObject;
        builtEnum;
        builtEnumObject;
        builtStaticEnumObject;
        builtIdFromConstant;
        builtDoAlias;
        renamedDo;
        renamedEnum;
        renamedExternalDo;
    };
    return TypeResolutionDo = _classThis;
})();
export { TypeResolutionDo };
// DOs detected by inheritance (no typeName decorator)
let ImportedSubclassDo = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "importedSubclassProp": Date }); })];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = Test2Do;
    var ImportedSubclassDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            ImportedSubclassDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
        importedSubclassProp;
    };
    return ImportedSubclassDo = _classThis;
})();
export { ImportedSubclassDo };
let LocalSubclassDo = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "localSubclassProp": Number }); })];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = ImportedSubclassDo;
    var LocalSubclassDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            LocalSubclassDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
        localSubclassProp;
    };
    return LocalSubclassDo = _classThis;
})();
export { LocalSubclassDo };
let RenamedSubclassDo = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "renamedSubclassProp": String }); })];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = RenamedLibDo;
    var RenamedSubclassDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            RenamedSubclassDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
        renamedSubclassProp;
    };
    return RenamedSubclassDo = _classThis;
})();
export { RenamedSubclassDo };
let BuiltSubclassDo = (() => {
    let _classDecorators = [((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), { "builtSubclassProp": Boolean }); })];
    let _classDescriptor;
    let _classExtraInitializers = [];
    let _classThis;
    let _classSuper = BuiltDo;
    var BuiltSubclassDo = class extends _classSuper {
        static { _classThis = this; }
        static {
            const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
            __esDecorate(null, _classDescriptor = { value: _classThis }, _classDecorators, { kind: "class", name: _classThis.name, metadata: _metadata }, null, _classExtraInitializers);
            BuiltSubclassDo = _classThis = _classDescriptor.value;
            if (_metadata) Object.defineProperty(_classThis, Symbol.metadata, { enumerable: true, configurable: true, writable: true, value: _metadata });
            __runInitializers(_classThis, _classExtraInitializers);
        }
        builtSubclassProp;
    };
    return BuiltSubclassDo = _classThis;
})();
export { BuiltSubclassDo };
// no DOs: properties remain untouched
export class NoDo {
    noDoProp;
}
export class NoDoSubclass extends Permission {
    noDoProp;
}
export class GlobalSubclass extends Array {
    noDoProp;
}
export class MixinSubclass extends (class extends BaseDoEntity {
}) {
    noDoProp;
}
;
import "./Test2Do";
import "libbuilt";
import "lib";
window["scout"]["DataObjectInventory"].get().add(TestDo, "test.Test", "test.TestDo");
window["scout"]["DataObjectInventory"].get().add(SecondInSameFileDo, "test.SecondInSameFile", "test.SecondInSameFileDo");
window["scout"]["DataObjectInventory"].get().add(ThirdInSameFileDo, "test.ThirdInSameFile", "test.ThirdInSameFileDo");
window["scout"]["DataObjectInventory"].get().add(WithGenericDoPropertyDo, "test.WithGenericDoProperty", "test.WithGenericDoPropertyDo");
window["scout"]["DataObjectInventory"].get().add(ImportedTypeNameDo, "test.ImportedTypeName", "test.ImportedTypeNameDo");
window["scout"]["DataObjectInventory"].get().add(NestedTypeNameDo, "test.NestedTypeName", "test.NestedTypeNameDo");
window["scout"]["DataObjectInventory"].get().add(EnumTypeNameDo, "test.EnumTypeName", "test.EnumTypeNameDo");
window["scout"]["DataObjectInventory"].get().add(TypeResolutionDo, "test.TypeResolution", "test.TypeResolutionDo");
