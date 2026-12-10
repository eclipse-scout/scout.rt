/*
 * Copyright (c) 2010, 2025 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import {Action, Button, NumberField, ObjectFactory, objectFactoryHints, ObjectModel, ObjectModelWithId, ObjectWithId, ObjectWithType, scout, StringField} from '../src/index';
import {LocaleSpecHelper} from '../src/testing/index';

describe('ObjectFactory', () => {
  let session: SandboxSession;
  beforeEach(() => {
    setFixtures(sandbox());
    session = sandboxSession();
    session.locale = new LocaleSpecHelper().createLocale(LocaleSpecHelper.DEFAULT_LOCALE);
    ObjectFactory.get().init();
    // Needed because some model adapters make JSON calls during initialization (e.g. Calendar.js)
    jasmine.Ajax.install();
    jasmine.clock().install();
  });

  afterEach(() => {
    jasmine.Ajax.uninstall();
    jasmine.clock().uninstall();
    delete window['my'];
    delete window['your'];
    delete window['test'];
  });

  it('creates objects which are registered in objectFactories', () => {
    session.init({
      $entryPoint: $('#sandbox')
    });
    // @ts-expect-error
    let registry = ObjectFactory.get()._registry;
    for (let objectType of registry.keys()) {
      let model = createSimpleModel(objectType as string, session);
      let obj = scout.create(model);
      expect(obj).toBeTruthy();
    }
  });

  it('scout.create works with KeyStroke', () => {
    // when creating a KeyStroke via factory, Action should be initialized.
    let keyStroke = scout.create('KeyStroke', {
      parent: session.desktop
    });
    expect(Action.prototype.isPrototypeOf(keyStroke)).toBe(true);
  });

  it('throws an error if no explicit type is specified', () => {
    expect(() => {
      ObjectFactory.get().create(null, {
        objectType: NumberField
      });
    }).toThrow();
  });

  it('throws an error if no object could be found', () => {
    expect(() => {
      ObjectFactory.get().create('UnknownObject');
    }).toThrow();
  });

  it('throws an error if argument list is wrong', () => {
    expect(() => {
      // @ts-expect-error
      ObjectFactory.get().create();
    }).toThrow();
    expect(() => {
      ObjectFactory.get().create('StringField');
    }).toThrow();
    expect(() => {
      ObjectFactory.get().create({
        // @ts-expect-error
        someProperty: 'someValue'
      });
    }).toThrow();
    expect(() => {
      ObjectFactory.get().create('', {});
    }).toThrow();
    expect(() => {
      ObjectFactory.get().create('', {}, {
        // @ts-expect-error
        objectType: StringField
      });
    }).toThrow();
  });

  describe('objectType', () => {
    let factory: ObjectFactory;

    class Obj implements ObjectWithType {
      objectType: string;
    }

    class ObjWithInit implements ObjectWithType {
      objectType: string;

      init(model: ObjectModel) {
      }
    }

    @objectFactoryHints({ensureObjectType: false})
    class ObjWithoutObjectType {
    }

    beforeEach(() => {
      factory = new ObjectFactory();
      factory.registerNamespace('objectFactorySpec', {Obj, ObjWithInit, ObjWithoutObjectType});
    });

    afterEach(() => {
      factory.removeFromNamespace([Obj, ObjWithInit, ObjWithoutObjectType]);
    });

    it('is put to the resulting object', () => {
      let object = factory.create(Obj);
      expect(object.objectType).toBe('objectFactorySpec.Obj');

      let model2: ObjectModel = {};
      let object2 = factory.create(ObjWithInit, model2);
      expect(model2.objectType).toBe('objectFactorySpec.ObjWithInit');
      expect(object2.objectType).toBe('objectFactorySpec.ObjWithInit');
    });

    it('is put to the resulting object, ignoring the object type of the model', () => {
      let model = {
        objectType: 'NumberField' // this objectType will be ignored
      };
      let object = factory.create(ObjWithInit, model);
      expect(object instanceof ObjWithInit).toBe(true);
      expect(model.objectType).toBe('objectFactorySpec.ObjWithInit');
      expect(object.objectType).toBe('objectFactorySpec.ObjWithInit');
    });

    it('does not put the objectType to the resulting object if ensureObjectType is set to false using objectTypeHints', () => {
      let object = factory.create(ObjWithoutObjectType, {});
      expect(object['objectType']).toBe(undefined);
    });
  });

  describe('id', () => {
    @objectFactoryHints({ensureId: true})
    class ObjWithId implements ObjectWithId {
      id: string;
    }

    @objectFactoryHints({ensureId: true})
    class ObjWithInitAndId implements ObjectWithId {
      id: string;

      init(model: ObjectModelWithId) {
        this.id = model.id;
      }
    }

    @objectFactoryHints({ensureId: false})
    class ExtendedObjWithInitAndDisabledId extends ObjWithInitAndId {
    }

    class ExtendedObjWithInitAndId extends ObjWithInitAndId {
    }

    class ObjWithoutId {
    }

    it('is set to the resulting object if ensureId is set to true using objectTypeHints', () => {
      let object = ObjectFactory.get().create(ObjWithId);
      expect(object instanceof ObjWithId).toBe(true);
      expect(object.id).toBeDefined();

      let objectWithInit = ObjectFactory.get().create(ObjWithInitAndId, {});
      expect(objectWithInit instanceof ObjWithInitAndId).toBe(true);
      expect(objectWithInit.id).toBeDefined();

      // Decorator is inherited from super class
      let extendedObjectWithInit = ObjectFactory.get().create(ExtendedObjWithInitAndId, {});
      expect(extendedObjectWithInit instanceof ExtendedObjWithInitAndId).toBe(true);
      expect(extendedObjectWithInit.id).toBeDefined();
    });

    it('does not override id passed by the model', () => {
      let object = ObjectFactory.get().create(ObjWithInitAndId, {
        id: '123'
      });
      expect(object instanceof ObjWithInitAndId).toBe(true);
      expect(object.id).toBe('123');
    });

    it('is not set to the resulting object if objectTypeHints decorator is not present', () => {
      let object = ObjectFactory.get().create(ObjWithoutId);
      expect(object instanceof ObjWithoutId).toBe(true);
      expect(object['id']).toBeUndefined();
    });

    it('is not set to the resulting object if ensureId is set to false using objectTypeHints', () => {
      let object = ObjectFactory.get().create(ExtendedObjWithInitAndDisabledId, {
        parent: session.desktop
      });
      expect(object instanceof ExtendedObjWithInitAndDisabledId).toBe(true);
      expect(object['id']).toBeUndefined();
    });
  });

  describe('uses the registered factory to create the object', () => {
    class ReplacedButton extends Button {

    }

    let factory: ObjectFactory;

    beforeEach(() => {
      factory = new ObjectFactory();
    });

    it('works with objectType as class reference', () => {
      factory.register(Button, () => new ReplacedButton());
      let button = factory.create(Button, {parent: session.desktop});
      expect(button instanceof ReplacedButton).toBe(true);

      let button2 = factory.create('Button', {parent: session.desktop});
      expect(button2 instanceof ReplacedButton).toBe(true);
    });

    it('works with objectType as string', () => {
      factory.register('Button', () => new ReplacedButton());
      let button = factory.create(Button, {parent: session.desktop});
      expect(button instanceof ReplacedButton).toBe(true);

      let button2 = factory.create('Button', {parent: session.desktop});
      expect(button2 instanceof ReplacedButton).toBe(true);
    });

    it('works with objectTypes that don\'t reference a class', () => {
      // Use Case: Scout maps KeyStrokeAdapter to ActionAdapter in its objectFactory since KeyStrokeAdapter does not exist.
      factory.register('CustomType', () => new Action());
      let action = factory.create('CustomType', {parent: session.desktop});
      expect(action instanceof Action).toBe(true);
    });

    it('works with objectTypes containing a namespace', () => {
      window['my'] = {};
      let my = window['my'];
      my.CustomField = class CustomField {
        constructor() {
          // nop
        }
      };

      my.CustomFieldExt = class CustomFieldExt extends my.CustomField {
        constructor() {
          super();
        }
      };

      factory.register('my.CustomField', () => new my.CustomFieldExt());
      let object = factory.create('my.CustomField', {parent: session.desktop});
      expect(object instanceof my.CustomFieldExt).toBe(true);

      let object2 = factory.create(my.CustomField, {parent: session.desktop});
      expect(object2 instanceof my.CustomFieldExt).toBe(true);

      let object3 = factory.create(my.CustomFieldExt, {parent: session.desktop});
      expect(object3 instanceof my.CustomFieldExt).toBe(true);
    });

    it('works with objectTypes containing a variant', () => {
      window['my'] = {};
      let my = window['my'];
      my.VarStringField = class VarStringField extends StringField {
        abc: any;

        constructor(model, abc) {
          super();
          this.abc = abc;
        }
      };

      let object = factory.create('StringField:my.Var', {parent: session.desktop});
      expect(object instanceof my.VarStringField).toBe(true);
      expect(object['abc']).toBeUndefined();

      let object2 = factory.create(my.VarStringField, {parent: session.desktop});
      expect(object2 instanceof my.VarStringField).toBe(true);
      expect(object2['abc']).toBeUndefined();

      // Should create the same result if the VarStringField is registered explicitly
      factory.register(my.VarStringField, model => new my.VarStringField(model, 'hi there'));
      let object3 = factory.create('StringField:my.Var', {parent: session.desktop});
      expect(object3 instanceof my.VarStringField).toBe(true);
      expect(object3['abc']).toBe('hi there');

      let object4 = factory.create(my.VarStringField, {parent: session.desktop});
      expect(object4 instanceof my.VarStringField).toBe(true);
      expect(object4['abc']).toBe('hi there');
    });

    it('works with objectTypes as string including a variant', () => {
      window['my'] = {};
      let my = window['my'];
      my.VarStringField = class VarStringField extends StringField {
        abc: any;

        constructor(abc) {
          super();
          this.abc = abc;
        }
      };

      factory.register('StringField:my.Var', () => new my.VarStringField('hi there'));
      let object = factory.create('StringField:my.Var', {parent: session.desktop});
      expect(object instanceof my.VarStringField).toBe(true);
      expect(object['abc']).toBe('hi there');

      let object2 = factory.create(my.VarStringField, {parent: session.desktop});
      expect(object2 instanceof my.VarStringField).toBe(true);
      expect(object2['abc']).toBe('hi there');
    });
  });

  describe('finds the correct constructor function if no factory is defined', () => {

    it('uses scout namespace by default', () => {
      // @ts-expect-error
      let object = ObjectFactory.get()._createObjectByType('StringField');
      expect(object instanceof StringField).toBe(true);
    });

    it('uses namespace of given object type if provided', () => {
      window['my'] = {};
      let my = window['my'];
      my.StringField = class StringField {
        constructor() {
          // nop
        }
      };
      let object = ObjectFactory.get().create('my.StringField');
      expect(object instanceof my.StringField).toBe(true);

      let object2 = ObjectFactory.get().create(my.StringField);
      expect(object2 instanceof my.StringField).toBe(true);
    });

    it('considers variants', () => {
      window['test'] = {};
      window['test'].VariantStringField = class VariantStringField {
        constructor() {
          // nop
        }
      };
      let object = ObjectFactory.get().create('test.StringField:Variant');
      expect(object).not.toBe(null);

      let object2 = ObjectFactory.get().create(window['test'].VariantStringField);
      expect(object2).not.toBe(null);
      delete window['test'];
    });

    // in this case namespace from objectType is also used as namespace for variant
    it('considers variants also within a custom namespace for object type', () => {
      window['my'] = {};
      let my = window['my'];
      my.VariantStringField = class VariantStringField {
        constructor() {
          // nop
        }
      };
      let object = ObjectFactory.get().create('my.StringField:Variant');
      expect(object instanceof my.VariantStringField).toBe(true); // objectType is 'my.StringField'

      let object2 = ObjectFactory.get().create(my.VariantStringField);
      expect(object2 instanceof my.VariantStringField).toBe(true);
    });

    it('considers variants also within a custom namespace for variant', () => {
      window['my'] = {};
      let my = window['my'];
      my.VariantStringField = class VariantStringField {
        constructor() {
          // nop
        }
      };
      let object = ObjectFactory.get().create('StringField:my.Variant');
      expect(object instanceof my.VariantStringField).toBe(true); // objectType is '[scout.]StringField'
    });

    it('considers variants also within a custom namespace for variant and a different variant for objectType', () => {
      window['your'] = {};
      let your = window['your'];
      your.VariantStringField = class VariantStringField {
        constructor() {
          // nop
        }
      };
      let object = ObjectFactory.get().create('my.StringField:your.Variant');
      expect(object instanceof your.VariantStringField).toBe(true); // objectType is 'my.StringField'
    });

    it('can handle too many variants in objectType', () => {
      window['my'] = {};
      let my = window['my'];
      my.VariantStringField = class VariantStringField {
        constructor() {
          // nop
        }
      };
      let object = ObjectFactory.get().create('my.StringField:Variant:Foo');
      expect(object instanceof my.VariantStringField).toBe(true);
    });

    it('can handle nested namespaces', () => {
      window['my'] = {
        inner: {
          space: {}
        }
      };
      let my = window['my'];
      my.inner.space.StringField = class StringField {
        constructor() {
          // nop
        }
      };
      let object = ObjectFactory.get().create('my.inner.space.StringField');
      expect(object instanceof my.inner.space.StringField).toBe(true);
    });

    it('throws errors', () => {
      window['my'] = {};
      let my = window['my'];
      my.VariantStringField = class VariantStringField {
        constructor() {
          // nop
        }
      };
      expect(() => {
        ObjectFactory.get().create('my.StringField:NotExistingVariant');
      }).toThrow();
    });

    describe('variantLenient', () => {
      it('tries to create an object without variant if with variant fails', () => {
        let options = {
          variantLenient: true
        };
        // @ts-expect-error
        let object = ObjectFactory.get()._createObjectByType('StringField:Variant', options);
        expect(object instanceof StringField).toBe(true);
      });

      it('tries to create an object without variant if with variant fails also with custom namespace', () => {
        window['my'] = {};
        let my = window['my'];
        my.StringField = class StringField {
          constructor() {
            // nop
          }
        };
        let options = {
          variantLenient: true
        };
        // @ts-expect-error
        let object = ObjectFactory.get()._createObjectByType('my.StringField:Variant', options);
        expect(object instanceof my.StringField).toBe(true);
      });
    });
  });

  describe('removeFromNamespace', () => {
    class Obj {
    }

    class Obj2 {
    }

    class Obj3 {
    }

    class Obj4 {
    }

    it('removes the objects from the namespace and the object type map', () => {
      let factory = new ObjectFactory();
      expect(window['osSpecNs1']).toBeUndefined();
      expect(factory.getObjectType(Obj)).toBeUndefined();
      expect(factory.getObjectType(Obj2)).toBeUndefined();

      factory.registerNamespace('osSpecNs1', {Obj, Obj2, Obj3});
      expect(Object.keys(window['osSpecNs1']).length).toBe(3);
      expect(window['osSpecNs1']['Obj']).toBe(Obj);
      expect(window['osSpecNs1']['Obj2']).toBe(Obj2);
      expect(window['osSpecNs1']['Obj3']).toBe(Obj3);
      expect(factory.getObjectType(Obj)).toBe('osSpecNs1.Obj');
      expect(factory.getObjectType(Obj2)).toBe('osSpecNs1.Obj2');
      expect(factory.getObjectType(Obj3)).toBe('osSpecNs1.Obj3');

      factory.registerNamespace('osSpecNs2', {Obj4});
      expect(Object.keys(window['osSpecNs2']).length).toBe(1);
      expect(window['osSpecNs2']['Obj4']).toBe(Obj4);
      expect(factory.getObjectType(Obj4)).toBe('osSpecNs2.Obj4');

      // Remove only Obj2
      factory.removeFromNamespace([Obj2]);
      expect(Object.keys(window['osSpecNs1']).length).toBe(2);
      expect(window['osSpecNs1']['Obj']).toBe(Obj);
      expect(window['osSpecNs1']['Obj2']).toBeUndefined();
      expect(window['osSpecNs1']['Obj3']).toBe(Obj3);
      expect(factory.getObjectType(Obj)).toBe('osSpecNs1.Obj');
      expect(factory.getObjectType(Obj2)).toBeUndefined();
      expect(factory.getObjectType(Obj3)).toBe('osSpecNs1.Obj3');

      // Remove all (including Obj2 which must do nothing)
      factory.removeFromNamespace([Obj, Obj2, Obj3, Obj4]);
      expect(window['osSpecNs1']).toBeUndefined();
      expect(window['osSpecNs2']).toBeUndefined();
      expect(factory.getObjectType(Obj)).toBeUndefined();
      expect(factory.getObjectType(Obj2)).toBeUndefined();
      expect(factory.getObjectType(Obj3)).toBeUndefined();
      expect(factory.getObjectType(Obj4)).toBeUndefined();

      // Remove nothing -> don't fail
      factory.removeFromNamespace([]);
    });

    it('removes objects of the scout namespace', () => {
      let factory = new ObjectFactory();
      factory.registerNamespace('scout', {ObjectFactorySpecScoutObj: Obj});
      expect(window['scout']['ObjectFactorySpecScoutObj']).toBe(Obj);
      expect(factory.getObjectType(Obj)).toBe('ObjectFactorySpecScoutObj');

      factory.removeFromNamespace([Obj]);
      expect(window['scout']['ObjectFactorySpecScoutObj']).toBeUndefined();
      expect(window['scout']).toBeDefined();
      expect(factory.getObjectType(Obj)).toBeUndefined();
    });

    it('removes objects of a namespace containing the separator', () => {
      let factory = new ObjectFactory();
      factory.registerNamespace('osSpec.ns3', {Obj});
      expect(window['osSpec.ns3']['Obj']).toBe(Obj);
      expect(factory.getObjectType(Obj)).toBe('osSpec.ns3.Obj');

      factory.removeFromNamespace([Obj]);
      expect(window['osSpec.ns3']).toBeUndefined();
      expect(factory.getObjectType(Obj)).toBeUndefined();
    });
  });
});
