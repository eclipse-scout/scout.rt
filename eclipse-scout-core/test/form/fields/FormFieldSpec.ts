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
  CheckBoxField, FormField, FormFieldMenu, FormFieldTile, FormFieldValidationResultProvider, GridData, GroupBox, Menu, NumberField, RadioButton, RadioButtonGroup, scout, Status, StringField, TileField, TileGrid, TreeVisitResult, Widget
} from '../../../src/index';
import {FormSpecHelper, MenuSpecHelper} from '../../../src/testing/index';
import {InitModelOf} from '../../../src/scout';

describe('FormField', () => {
  let session: SandboxSession;
  let helper: FormSpecHelper;
  let menuHelper: MenuSpecHelper;

  beforeEach(() => {
    setFixtures(sandbox());
    session = sandboxSession();
    helper = new FormSpecHelper(session);
    menuHelper = new MenuSpecHelper(session);
  });

  class SpecFormField extends FormField {
    override _render() {
      this.addContainer(this.$parent, 'form-field');
      this.addLabel();
      this.addMandatoryIndicator();
      this.addField(this.$parent.makeDiv());
      this.addStatus();
    }

    override _isSuppressStatusField(): boolean {
      return super._isSuppressStatusField();
    }

    override _isSuppressStatusIcon(): boolean {
      return super._isSuppressStatusIcon();
    }

    override _removeField() {
      super._removeField();
    }

    override _removeStatus() {
      super._removeStatus();
    }
  }

  function createFormField(model: InitModelOf<FormField>): SpecFormField {
    let formField = new SpecFormField();
    formField.init(model);
    return formField;
  }

  describe('inheritance', () => {
    let formField, model;

    beforeEach(() => {
      model = helper.createFieldModel();
      formField = new SpecFormField();
      formField.init(model);
    });

    it('inherits from Widget', () => {
      expect(Widget.prototype.isPrototypeOf(formField)).toBe(true);
    });

  });

  describe('_initProperty', () => {
    let formField, model;

    beforeEach(() => {
      model = helper.createFieldModel();
      formField = new SpecFormField();
    });

    it('gridDataHints are extended (not replaced) on init when gridDataHints is a plain object', () => {
      let defaultGridDataHints = formField.gridDataHints;
      expect(defaultGridDataHints instanceof GridData).toBe(true);
      // expect one of the many default values of GridData
      expect(defaultGridDataHints.fillHorizontal).toBe(true);

      model.gridDataHints = {
        fillHorizontal: false
      };
      formField.init(model);

      // we expect to have still the same instance
      expect(defaultGridDataHints).toBe(formField.gridDataHints);
      // expect that the default gridDataHints property has been overridden with the property passed to the init function
      expect(formField.gridDataHints.fillHorizontal).toBe(false);
    });

    it('gridDataHints are replaced when gridDataHints is instanceof GridData', () => {
      let gridDataHints = new GridData();
      model.gridDataHints = gridDataHints;
      formField.init(model);
      expect(formField.gridDataHints).toBe(gridDataHints);
    });

  });

  describe('property label position', () => {
    let formField, model;

    beforeEach(() => {
      model = helper.createFieldModel();
      formField = new StringField();
      formField.init(model);
    });

    describe('position on_field', () => {

      beforeEach(() => {
        formField.label = 'labelName';
        formField.labelPosition = FormField.LabelPosition.ON_FIELD;
      });

      it('sets the label as placeholder', () => {
        formField.render();
        expect(formField.$label.html()).toBeFalsy();
        expect(formField.$field.attr('placeholder')).toBe(formField.label);
      });

      it('does not call field._renderLabelPosition initially', () => {
        formField.render();
        expect(formField.$label.html()).toBeFalsy();
        expect(formField.$field.attr('placeholder')).toBe(formField.label);

        spyOn(formField, '_renderLabelPosition');
        expect(formField._renderLabelPosition).not.toHaveBeenCalled();
      });
    });

    describe('position top', () => {

      beforeEach(() => {
        formField.label = 'labelName';
        formField.labelPosition = FormField.LabelPosition.TOP;
      });

      it('guarantees a minimum height if label is empty', () => {
        formField.label = '';
        formField.render();
        expect(formField.$label.html()).toBe('&nbsp;');
        expect(formField.$label).toBeVisible();
      });

    });

    it('does not display a status if status visible = false', () => {
      formField.statusVisible = false;
      formField.render();

      expect(formField.$status.isVisible()).toBe(false);
    });

  });

  describe('disabled style read-only', () => {

    let formField;

    beforeEach(() => {
      formField = helper.createField('StringField', session.desktop);
    });

    it('sets css class \'read-only\' when field is disabled and setDisabledStyle has been called ', () => {
      formField.render();
      formField.setDisabledStyle(Widget.DisabledStyle.READ_ONLY);
      formField.setEnabled(false);
      expect(formField.$field.attr('class')).toContain('read-only');
      formField.setEnabled(true);
      expect(formField.$field.attr('class')).not.toContain('read-only');
    });

  });

  describe('disabled style masked', () => {
    let formField;

    beforeEach(() => {
      formField = helper.createField('StringField', session.desktop);
    });

    it('creates masked indicator when field is disabled and setDisabledStyle have been called', () => {
      formField.render();
      formField.setDisabledStyle(Widget.DisabledStyle.MASKED);
      formField.setEnabled(false);
      expect(formField.$container.children('.masked-indicator').length).toBe(1);
      expect(formField.$container.attr('class')).toContain('masked');
      formField.setEnabled(true);
      expect(formField.$container.children('.masked-indicator').length).toBe(0);
      expect(formField.$container.attr('class')).not.toContain('masked');
    });
  });

  describe('property placeholder', () => {
    it('can be set initially', () => {
      let formField = scout.create(StringField, {
        parent: session.desktop,
        placeholder: 'placeholderText'
      });
      formField.render();
      expect(formField.$field.attr('placeholder')).toBe('placeholderText');

      formField.setPlaceholder(null);
      expect(formField.$field).not.toHaveAttr('placeholder');

      formField.setPlaceholder('placeholderText2');
      expect(formField.$field.attr('placeholder')).toBe('placeholderText2');
    });

    it('can be changed dynamically', () => {
      let formField = scout.create(StringField, {
        parent: session.desktop
      });
      formField.setPlaceholder('placeholderText');
      formField.render();
      expect(formField.$field.attr('placeholder')).toBe(formField.placeholder);

      formField.setPlaceholder(null);
      expect(formField.$field).not.toHaveAttr('placeholder');

      formField.setPlaceholder('placeholderText2');
      expect(formField.$field.attr('placeholder')).toBe('placeholderText2');
    });

    it('is ignored if label position is set to on_field', () => {
      let formField = scout.create(StringField, {
        parent: session.desktop,
        placeholder: 'placeholderText',
        label: 'labelName',
        labelPosition: FormField.LabelPosition.ON_FIELD
      });
      formField.render();
      expect(formField.$label.html()).toBeFalsy();
      expect(formField.$field.attr('placeholder')).toBe('labelName');

      formField.setLabelPosition(FormField.LabelPosition.TOP);
      expect(formField.$field.attr('placeholder')).toBe('placeholderText');

      formField.setLabelPosition(FormField.LabelPosition.ON_FIELD);
      expect(formField.$field.attr('placeholder')).toBe('labelName');

      formField.setLabel(null);
      expect(formField.$field).not.toHaveAttr('placeholder');

      formField.setLabelPosition(FormField.LabelPosition.BOTTOM);
      expect(formField.$field.attr('placeholder')).toBe('placeholderText');
    });
  });

  describe('property tooltipText', () => {
    let formField, model;

    beforeEach(() => {
      model = helper.createFieldModel();
      formField = createFormField(model);
    });

    it('adds class has-tooltip if there is a tooltip text', () => {
      formField.tooltipText = 'hello';
      formField.render();
      expect(formField.$container).toHaveClass('has-tooltip');

      formField.setTooltipText(null);
      expect(formField.$container).not.toHaveClass('has-tooltip');
    });
  });

  describe('property tooltipAnchor', () => {
    let formField, model;

    beforeEach(() => {
      model = helper.createFieldModel();
      formField = createFormField(model);
    });

    it('hasStatusTooltip / hasOnFieldTooltip', () => {
      expect(formField.tooltipText).toBeFalsy();
      expect(formField.hasStatusTooltip()).toBe(false);
      expect(formField.hasOnFieldTooltip()).toBe(false);

      formField.setTooltipText('foo');
      expect(formField.hasStatusTooltip()).toBe(true);
      expect(formField.hasOnFieldTooltip()).toBe(false);

      formField.setTooltipAnchor(FormField.TooltipAnchor.ON_FIELD);
      expect(formField.hasStatusTooltip()).toBe(false);
      expect(formField.hasOnFieldTooltip()).toBe(true);
    });

    it('show tooltip on status-icon click or on on-field hover', () => {
      formField.render();
      formField.setTooltipText('foo');

      // expect a status-icon
      expect(formField.$field.hasClass('has-tooltip')).toBe(true);

      // expect status-icon to become invisible
      formField.setTooltipAnchor(FormField.TooltipAnchor.ON_FIELD);
      expect(formField.$field.hasClass('has-tooltip')).toBe(false);
    });

  });

  describe('property tooltipHtmlEnabled', () => {

    it('if false, encodes html in tooltip', () => {
      let field = scout.create(StringField, {
        parent: session.desktop,
        tooltipText: '<b>text</b>'
      });
      field.render();
      field.fieldStatus.doAction();
      expect(field.fieldStatus.tooltip.htmlEnabled).toBe(false);
      expect(field.fieldStatus.tooltip.$content.html()).toBe('&lt;b&gt;text&lt;/b&gt;');
    });

    it('if true, does not encode html in tooltip', () => {
      let field = scout.create(StringField, {
        parent: session.desktop,
        tooltipText: '<b>text</b>',
        tooltipHtmlEnabled: true
      });
      field.render();
      field.fieldStatus.doAction();
      expect(field.fieldStatus.tooltip.htmlEnabled).toBe(true);
      expect(field.fieldStatus.tooltip.$content.html()).toBe('<b>text</b>');
    });

    it('can be changed dynamically', () => {
      let field = scout.create(StringField, {
        parent: session.desktop,
        tooltipText: '<b>text</b>'
      });
      field.render();
      field.setTooltipHtmlEnabled(true);
      field.fieldStatus.doAction();
      expect(field.fieldStatus.tooltip.htmlEnabled).toBe(true);
      expect(field.fieldStatus.tooltip.$content.html()).toBe('<b>text</b>');

      field.setTooltipHtmlEnabled(false); // closes tooltip
      field.fieldStatus.doAction();
      expect(field.fieldStatus.tooltip.htmlEnabled).toBe(false);
      expect(field.fieldStatus.tooltip.$content.html()).toBe('&lt;b&gt;text&lt;/b&gt;');
    });

    it('also affects error status tooltip', () => {
      let field = scout.create(StringField, {
        parent: session.desktop,
        errorStatus: {
          message: '<b>error</b>',
          severity: Status.Severity.ERROR
        },
        tooltipHtmlEnabled: true
      });
      field.render();
      // Tooltip is already open because tooltip.autoRemove is false on severity error
      expect(field.fieldStatus.tooltip.htmlEnabled).toBe(true);
      expect(field.fieldStatus.tooltip.$content.html()).toBe('<b>error</b>');

      field.setTooltipHtmlEnabled(false);
      expect(field.fieldStatus.tooltip.htmlEnabled).toBe(false);
      expect(field.fieldStatus.tooltip.$content.html()).toBe('&lt;b&gt;error&lt;/b&gt;');

      field.setTooltipHtmlEnabled(true);
      expect(field.fieldStatus.tooltip.htmlEnabled).toBe(true);
      expect(field.fieldStatus.tooltip.$content.html()).toBe('<b>error</b>');
    });
  });

  describe('property menus', () => {
    let formField, model;

    beforeEach(() => {
      model = helper.createFieldModel();
      formField = createFormField(model);
    });

    it('ensures this.menus is not null', () => {
      let menu = scout.create(Menu, {
        parent: formField
      });
      formField.setMenus([menu]);
      expect(formField.menus).toBeDefined();
      expect(formField.menus.length).toBe(1);

      formField.setMenus(null);
      expect(formField.menus).toBeDefined();
      expect(formField.menus.length).toBe(0);
    });

    it('adds class has-menus if there are menus', () => {
      let menu = scout.create(Menu, {
        parent: formField
      });
      formField.setMenusVisible(true);
      formField.setMenus([menu]);
      formField.render();
      expect(formField.$container).toHaveClass('has-menus');

      formField.setMenus([]);
      expect(formField.$container).not.toHaveClass('has-menus');
    });

    it('adds class has-menus has-tooltip if there are menus and a tooltip', () => {
      let menu = scout.create(Menu, {
        parent: formField
      });
      formField.setMenusVisible(true);
      formField.setMenus([menu]);
      formField.setTooltipText('hello');
      formField.render();
      expect(formField.$container).toHaveClass('has-menus');
      expect(formField.$container).toHaveClass('has-tooltip');

      formField.setMenus([]);
      formField.setTooltipText(null);
      expect(formField.$container).not.toHaveClass('has-menus');
      expect(formField.$container).not.toHaveClass('has-tooltip');
    });

    it('toggles has-menus class when visibility changes', () => {
      let menu = scout.create(Menu, {
        parent: formField
      });
      formField.setMenus([menu]);
      formField.render();
      expect(formField.$container).toHaveClass('has-menus');

      menu.setVisible(false);
      expect(formField.$container).not.toHaveClass('has-menus');

      menu.setVisible(true);
      expect(formField.$container).toHaveClass('has-menus');

      formField.setMenusVisible(false);
      expect(formField.$container).not.toHaveClass('has-menus');

      menu.setVisible(false);
      formField.setMenusVisible(true);
      expect(formField.$container).not.toHaveClass('has-menus');

      let menu2 = scout.create(Menu, {
        parent: formField
      });
      formField.setMenus([menu, menu2]);
      expect(formField.$container).toHaveClass('has-menus');

      menu.setVisible(true);
      formField.setMenus([menu]);
      expect(formField.$container).toHaveClass('has-menus');
      menu2.setVisible(false); // check that listener is detached
      expect(formField.$container).toHaveClass('has-menus');
    });

    it('updates menus on status when visibility changes', () => {
      let menu = scout.create(Menu, {
        parent: formField
      });
      let menu2 = scout.create(Menu, {
        parent: formField,
        visible: false
      });
      formField.setMenus([menu, menu2]);
      formField.render();
      expect(formField.menus).toEqual([menu, menu2]);
      expect(formField.fieldStatus.menus).toEqual([menu]);

      formField.fieldStatus.showContextMenu();
      expect(formField.fieldStatus.contextMenu.$visibleMenuItems().length).toBe(1);
      formField.fieldStatus.hideContextMenu();

      menu2.setVisible(true);
      expect(formField.menus).toEqual([menu, menu2]);
      expect(formField.fieldStatus.menus).toEqual([menu, menu2]);

      formField.fieldStatus.showContextMenu();
      expect(formField.fieldStatus.contextMenu.$visibleMenuItems().length).toBe(2);
      formField.fieldStatus.hideContextMenu();
    });

    it('is filtered by currentMenuTypes and defaultMenuTypes', () => {
      let menu1 = menuHelper.createMenu(menuHelper.createModel('menu1', ['test.MenuType1', 'test.MenuType2']));
      let menu2 = menuHelper.createMenu(menuHelper.createModel('menu2', ['test.MenuType1']));
      let menu3 = menuHelper.createMenu(menuHelper.createModel('menu3'));
      let currentMenuTypes = [];

      formField._getCurrentMenuTypes = () => currentMenuTypes;

      formField.setMenus([menu1, menu2, menu3]);
      formField.render();
      expect(formField.getContextMenuItems()).toEqual([menu1, menu2, menu3]);

      currentMenuTypes = ['test.MenuType1'];
      expect(formField.getContextMenuItems()).toEqual([menu1, menu2]);

      currentMenuTypes = ['test.MenuType2'];
      expect(formField.getContextMenuItems()).toEqual([menu1]);

      formField.defaultMenuTypes = ['test.MenuType1', 'test.MenuType2'];
      expect(formField.getContextMenuItems()).toEqual([menu1, menu3]);

      currentMenuTypes = ['test.MenuType1'];
      expect(formField.getContextMenuItems()).toEqual([menu1, menu2, menu3]);

      currentMenuTypes = [];
      expect(formField.getContextMenuItems()).toEqual([menu1, menu2, menu3]);
    });
  });

  describe('property status visible', () => {
    let formField, model;

    beforeEach(() => {
      model = helper.createFieldModel();
      formField = createFormField(model);
    });

    it('shows a status if status visible = true', () => {
      formField.statusVisible = true;
      formField.render();

      expect(formField.$status.isVisible()).toBe(true);
    });

    it('does not show a status if status visible = false', () => {
      formField.statusVisible = false;
      formField.render();

      expect(formField.$status.isVisible()).toBe(false);
    });

    it('shows a status even though status visible is false but tooltipText is set', () => {
      formField.statusVisible = false;
      formField.tooltipText = 'hello';
      formField.render();

      expect(formField.$status.isVisible()).toBe(true);
      formField.setTooltipText(null);
      expect(formField.$status.isVisible()).toBe(false);
    });

    it('shows a status even though status visible is false but errorStatus is set', () => {
      formField.statusVisible = false;
      formField.errorStatus = new Status({
        message: 'error',
        severity: Status.Severity.ERROR
      });
      formField.render();

      expect(formField.$status.isVisible()).toBe(true);
      formField.setErrorStatus(null);
      expect(formField.$status.isVisible()).toBe(false);
    });

  });

  it('property suppressStatus', () => {
    let formField = createFormField(helper.createFieldModel());
    expect(formField.suppressStatus).toEqual(null); // default value
    expect(formField._isSuppressStatusField()).toBe(false);
    expect(formField._isSuppressStatusIcon()).toBe(false);

    formField.setSuppressStatus(FormField.SuppressStatus.ALL);
    expect(formField._isSuppressStatusField()).toBe(true);
    expect(formField._isSuppressStatusIcon()).toBe(true);

    formField.setSuppressStatus(FormField.SuppressStatus.ICON);
    expect(formField._isSuppressStatusField()).toBe(false);
    expect(formField._isSuppressStatusIcon()).toBe(true);

    formField.setSuppressStatus(FormField.SuppressStatus.FIELD);
    expect(formField._isSuppressStatusField()).toBe(true);
    expect(formField._isSuppressStatusIcon()).toBe(false);
  });

  describe('property errorStatus', () => {
    let formField, model;

    beforeEach(() => {
      model = helper.createFieldModel();
      formField = createFormField(model);
    });

    it('added by addErrorStatus with Status and String as argument', () => {
      expect(formField.errorStatus).toEqual(null);

      formField.addErrorStatus(Status.warning('warning'));
      expect(formField.errorStatus).toBeTruthy();
      expect(formField.errorStatus.message).toEqual('warning');
      expect(formField.errorStatus.severity).toEqual(Status.Severity.WARNING);

      formField.clearErrorStatus();
      expect(formField.errorStatus).toEqual(null);

      formField.addErrorStatus('error');
      expect(formField.errorStatus).toBeTruthy();
      expect(formField.errorStatus.message).toEqual('error');
      expect(formField.errorStatus.severity).toEqual(Status.Severity.ERROR);

      formField.clearErrorStatus();
      expect(formField.errorStatus).toEqual(null);
    });
  });

  describe('property visible', () => {
    let formField, model;

    beforeEach(() => {
      model = helper.createFieldModel();
      formField = createFormField(model);
    });

    it('shows the field if visible = true', () => {
      formField.setVisible(true);
      formField.render();

      expect(formField.$container.isVisible()).toBe(true);
    });

    it('does not show the field if visible = false', () => {
      formField.setVisible(false);
      formField.render();

      expect(formField.$container.isVisible()).toBe(false);
    });

    it('hides the status message if field is made invisible', () => {
      formField.errorStatus = new Status({
        message: 'error',
        severity: Status.Severity.ERROR
      });
      formField.render();

      expect(formField.$container.isVisible()).toBe(true);
      expect(formField.tooltip().rendered).toBe(true);
      expect($('.tooltip').length).toBe(1);

      formField.setVisible(false);
      expect(formField.tooltip()).toBe(null);
      expect($('.tooltip').length).toBe(0);
    });

    it('shows the status message if field is made visible', () => {
      formField.errorStatus = new Status({
        message: 'error',
        severity: Status.Severity.ERROR
      });
      formField.setVisible(false);
      formField.render();

      expect(formField.$container.isVisible()).toBe(false);
      expect(formField.tooltip()).toBe(null);
      expect($('.tooltip').length).toBe(0);

      formField.setVisible(true);
      expect(formField.tooltip().rendered).toBe(true);
      expect($('.tooltip').length).toBe(1);
    });

  });

  describe('property saveNeeded', () => {
    it('is set to false if checkSaveNeeded is false even if a child needs to be saved', () => {
      let groupBox = scout.create(GroupBox, {
        parent: session.desktop,
        checkSaveNeeded: false,
        fields: [{
          objectType: StringField
        }]
      });
      expect(groupBox.saveNeeded).toBe(false);

      groupBox.fields[0].touch();
      expect(groupBox.saveNeeded).toBe(false);

      groupBox.fields[0].markAsSaved();
      expect(groupBox.saveNeeded).toBe(false);

      (groupBox.fields[0] as StringField).setValue('asdf');
      expect(groupBox.saveNeeded).toBe(false);
    });
  });

  describe('property empty', () => {
    it('is set to false if at least one child field is not empty', () => {
      let groupBox = scout.create(GroupBox, {
        parent: session.desktop,
        fields: [{
          objectType: StringField,
          id: 'FirstField',
          value: 'hi'
        }, {
          objectType: StringField,
          id: 'SecondField'
        }]
      });
      expect(groupBox.empty).toBe(false);
      expect(groupBox.widget('FirstField', FormField).empty).toBe(false);
      expect(groupBox.widget('SecondField', FormField).empty).toBe(true);

      groupBox = scout.create(GroupBox, {
        parent: session.desktop,
        fields: [{
          objectType: StringField,
          id: 'FirstField'
        }, {
          objectType: GroupBox,
          fields: [{
            objectType: StringField,
            id: 'SecondField',
            value: 'hi'
          }]
        }]
      });
      expect(groupBox.empty).toBe(false);
      expect(groupBox.fields[1].empty).toBe(false);
      expect(groupBox.widget('FirstField', FormField).empty).toBe(true);
      expect(groupBox.widget('SecondField', FormField).empty).toBe(false);
    });

    it('is updated if a child field changes its empty state', () => {
      let groupBox = scout.create(GroupBox, {
        parent: session.desktop,
        fields: [{
          objectType: StringField,
          id: 'FirstField',
          value: 'hi'
        }, {
          objectType: StringField,
          id: 'SecondField'
        }]
      });
      let firstField = groupBox.widget('FirstField', StringField);
      let secondField = groupBox.widget('SecondField', StringField);
      expect(firstField.empty).toBe(false);
      expect(secondField.empty).toBe(true);
      expect(groupBox.empty).toBe(false);

      firstField.setValue(null);
      expect(firstField.empty).toBe(true);
      expect(secondField.empty).toBe(true);
      expect(groupBox.empty).toBe(true);

      secondField.setValue('hi');
      expect(firstField.empty).toBe(true);
      expect(secondField.empty).toBe(false);
      expect(groupBox.empty).toBe(false);
    });

    it('is updated if fields are removed or added', () => {
      let groupBox = scout.create(GroupBox, {
        parent: session.desktop,
        fields: [{
          objectType: GroupBox,
          fields: [{
            objectType: StringField,
            id: 'FirstField'
          }]
        }, {
          objectType: StringField,
          id: 'SecondField'
        }]
      });
      expect(groupBox.empty).toBe(true);

      let firstField = groupBox.widget('FirstField', StringField);
      let childGroupBox = groupBox.fields[0] as GroupBox;
      firstField.setValue('hi');
      expect(groupBox.empty).toBe(false);

      childGroupBox.deleteField(firstField);
      expect(groupBox.empty).toBe(true);

      let newField = scout.create(StringField, {parent: groupBox});
      childGroupBox.insertField(newField);
      expect(groupBox.empty).toBe(true);

      newField.setValue('hi');
      expect(groupBox.empty).toBe(false);

      newField.setValue(null);
      expect(groupBox.empty).toBe(true);

      // Insert a new field that is not empty
      let newField2 = scout.create(StringField, {
        parent: groupBox,
        value: '123'
      });
      childGroupBox.insertField(newField2);
      expect(groupBox.empty).toBe(false);
    });

    it('works if field is temporarily removed', () => {
      let groupBox = scout.create(GroupBox, {
        parent: session.desktop,
        fields: [{
          objectType: StringField,
          id: 'FirstField',
          value: 'hi'
        }, {
          objectType: StringField,
          id: 'SecondField'
        }]
      });
      expect(groupBox.empty).toBe(false);

      let firstField = groupBox.widget('FirstField', StringField);
      firstField.setOwner(session.desktop);
      groupBox.deleteField(firstField);
      expect(groupBox.empty).toBe(true);

      groupBox.insertField(firstField);
      expect(groupBox.empty).toBe(false);
    });

    it('works if field is in a menu', () => {
      let groupBox = scout.create(GroupBox, {parent: session.desktop});
      expect(groupBox.empty).toBe(true);

      let menu = scout.create(FormFieldMenu, {
        parent: groupBox,
        field: {
          objectType: StringField
        }
      });
      groupBox.insertMenu(menu);
      let menubarField = (menu.field as StringField);
      menubarField.setValue('hi');
      expect(groupBox.empty).toBe(false);

      groupBox.deleteMenu(menu);
      expect(groupBox.empty).toBe(true);
    });

    it('does not visit children too many times during init to compute empty state', () => {
      let areChildrenEmptySpy = spyOn(FormField.prototype, 'areChildrenEmpty').and.callThrough();
      scout.create(GroupBox, {
        parent: session.desktop,
        fields: [{
          objectType: GroupBox,
          fields: [{
            objectType: StringField,
            id: 'FirstField'
          }]
        }, {
          objectType: StringField,
          id: 'SecondField'
        }]
      });
      expect(areChildrenEmptySpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('checkEmpty', () => {
    it('sets empty to true if checkEmpty is false even if a child is not empty', () => {
      let groupBox = scout.create(GroupBox, {
        parent: session.desktop,
        checkEmpty: false,
        fields: [{
          objectType: StringField
        }]
      });
      let stringField = (groupBox.fields[0] as StringField);
      expect(stringField.empty).toBe(true);
      expect(groupBox.empty).toBe(true);

      stringField.setValue('value');
      expect(stringField.empty).toBe(false);
      expect(groupBox.empty).toBe(true);

      stringField.setValue(null);
      expect(stringField.empty).toBe(true);
      expect(groupBox.empty).toBe(true);
    });

    it('updates empty if checkEmpty is toggled', () => {
      let groupBox = scout.create(GroupBox, {
        parent: session.desktop,
        fields: [{
          objectType: StringField,
          value: 'value'
        }]
      });
      let stringField = (groupBox.fields[0] as StringField);
      expect(stringField.empty).toBe(false);
      expect(groupBox.empty).toBe(false);

      stringField.setCheckEmpty(false);
      expect(stringField.empty).toBe(true);
      expect(groupBox.empty).toBe(true);

      stringField.setCheckEmpty(true);
      expect(stringField.empty).toBe(false);
      expect(groupBox.empty).toBe(false);
    });

    it('accepts a function to provide a custom empty computation', () => {
      let groupBox = scout.create(GroupBox, {
        parent: session.desktop,
        fields: [{
          objectType: NumberField,
          value: 1
        }, {
          objectType: StringField,
          value: 'value'
        }]
      });
      let stringField = (groupBox.fields[1] as StringField);
      expect(stringField.empty).toBe(false);

      let numberField = (groupBox.fields[0] as NumberField);
      stringField.setCheckEmpty(() => numberField.value === 1);
      expect(stringField.empty).toBe(true);

      numberField.setValue(3);
      expect(stringField.empty).toBe(true); // Still true, updateEmpty not triggered

      stringField.updateEmpty();
      expect(stringField.empty).toBe(false);

      stringField.setValue(null);
      expect(stringField.empty).toBe(false); // Still false, default function is not called

      stringField.setCheckEmpty(defaultCheckEmpty => numberField.value === 1 || defaultCheckEmpty());
      expect(stringField.empty).toBe(true);
    });
  });

  function createVisitStructure() {
    return scout.create(GroupBox, {
      parent: session.desktop,
      fields: [{
        objectType: StringField
      }, {
        objectType: CheckBoxField
      }, {
        objectType: GroupBox,
        toSkip: true,
        fields: [{
          objectType: StringField
        }, {
          objectType: RadioButtonGroup,
          fields: [{
            objectType: RadioButton
          }, {
            objectType: RadioButton,
            selected: true
          }]
        }]
      }, {
        objectType: GroupBox,
        fields: [{
          objectType: StringField
        }]
      }],
      responsive: true
    });
  }

  function createMixedVisitingStructure(): GroupBox {
    return scout.create(GroupBox, {
      parent: session.desktop,
      fields: [{
        objectType: TileField,
        tileGrid: {
          objectType: TileGrid,
          tiles: [{
            objectType: FormFieldTile,
            tileWidget: {
              objectType: GroupBox,
              id: 'TileBox',
              fields: [{
                objectType: StringField
              }]
            }
          }]
        }
      }, {
        objectType: StringField
      }],
      menus: [{
        objectType: FormFieldMenu,
        field: {
          objectType: StringField,
          id: 'MenuField'
        }
      }]
    });
  }

  function expectVisited(field) {
    expect(field.hasBeenVisited).toBeTruthy();
  }

  function expectNotVisited(field) {
    expect(field.hasBeenVisited).toBeFalsy();
  }

  describe('visitFields', () => {
    it('visits each field', () => {
      let groupBox = createVisitStructure();
      groupBox.visitFields(field => {
        field['hasBeenVisited'] = true;
      });

      expectVisited(groupBox);
      expectVisited(groupBox.fields[0]);
      expectVisited(groupBox.fields[1]);
      let box1 = groupBox.fields[2] as GroupBox;
      expectVisited(box1);
      expectVisited(box1.fields[0]);
      let radioButtonGroup = box1.fields[1] as RadioButtonGroup<any>;
      expectVisited(radioButtonGroup);
      expectVisited(radioButtonGroup.fields[0]);
      expectVisited(radioButtonGroup.fields[1]);
      let box2 = groupBox.fields[3] as GroupBox;
      expectVisited(box2);
      expectVisited(box2.fields[0]);
    });

    it('visits child fields of non-widgets as well', () => {
      let groupBox = createMixedVisitingStructure();
      groupBox.visitFields(field => {
        field['hasBeenVisited'] = true;
      });

      expectVisited(groupBox);
      expectVisited(groupBox.fields[0]);
      expectVisited(groupBox.fields[1]);
      expectVisited(groupBox.widget('TileBox', GroupBox));
      expectVisited(groupBox.widget('TileBox', GroupBox).fields[0]);
      expectVisited(groupBox.widget('MenuField', FormField));
    });

    it('does not visits child fields of non-widgets if limitToSameFieldTree is true', () => {
      let groupBox = createMixedVisitingStructure();
      groupBox.visitFields(field => {
        field['hasBeenVisited'] = true;
      }, {limitToSameFieldTree: true});

      expectVisited(groupBox);
      expectVisited(groupBox.fields[0]);
      expectVisited(groupBox.fields[1]);
      expectNotVisited(groupBox.widget('TileBox', GroupBox));
      expectNotVisited(groupBox.widget('TileBox', GroupBox).fields[0]);
      expectNotVisited(groupBox.widget('MenuField', FormField));
    });

    it('only visits first child fields if firstLevelFieldsOnly is true', () => {
      let groupBox = createMixedVisitingStructure();
      groupBox.visitFields(field => {
        field['hasBeenVisited'] = true;
      }, {firstLevelFieldsOnly: true});

      expectVisited(groupBox);
      expectVisited(groupBox.fields[0]);
      expectVisited(groupBox.fields[1]);
      expectNotVisited(groupBox.widget('TileBox', GroupBox));
      expectNotVisited(groupBox.widget('TileBox', GroupBox).fields[0]);
      expectVisited(groupBox.widget('MenuField', FormField));

      groupBox = createMixedVisitingStructure();
      groupBox.fields[0].visitFields(field => {
        field['hasBeenVisited'] = true;
      }, {firstLevelFieldsOnly: true});

      expectNotVisited(groupBox);
      expectVisited(groupBox.fields[0]);
      expectNotVisited(groupBox.fields[1]);
      expectVisited(groupBox.widget('TileBox', GroupBox));
      expectNotVisited(groupBox.widget('TileBox', GroupBox).fields[0]);
      expectNotVisited(groupBox.widget('MenuField', FormField));
    });

    it('can skip subtree of a group box when returning TreeVisitResult.SKIP_SUBTREE', () => {
      let groupBox = createVisitStructure();
      groupBox.visitFields(field => {
        field['hasBeenVisited'] = true;
        if (field['toSkip']) {
          return TreeVisitResult.SKIP_SUBTREE;
        }
        return TreeVisitResult.CONTINUE;
      });

      expectVisited(groupBox);
      expectVisited(groupBox.fields[0]);
      expectVisited(groupBox.fields[1]);
      let box1 = groupBox.fields[2] as GroupBox;
      expectVisited(box1);
      expectNotVisited(box1.fields[0]);
      let radioButtonGroup = box1.fields[1] as RadioButtonGroup<any>;
      expectNotVisited(radioButtonGroup);
      expectNotVisited(radioButtonGroup.fields[0]);
      expectNotVisited(radioButtonGroup.fields[1]);
      let box2 = groupBox.fields[3] as GroupBox;
      expectVisited(box2);
      expectVisited(box2.fields[0]);
    });

    it('can skip subtree of radio button group when returning TreeVisitResult.SKIP_SUBTREE', () => {
      let groupBox = createVisitStructure();
      groupBox.visitFields(field => {
        field['hasBeenVisited'] = true;
        if (field instanceof RadioButtonGroup) {
          return TreeVisitResult.SKIP_SUBTREE;
        }
        return TreeVisitResult.CONTINUE;
      });

      expectVisited(groupBox);
      expectVisited(groupBox.fields[0]);
      expectVisited(groupBox.fields[1]);
      let box1 = groupBox.fields[2] as GroupBox;
      expectVisited(box1);
      expectVisited(box1.fields[0]);
      let radioButtonGroup = box1.fields[1] as RadioButtonGroup<any>;
      expectVisited(radioButtonGroup);
      expectNotVisited(radioButtonGroup.fields[0]);
      expectNotVisited(radioButtonGroup.fields[1]);
      let box2 = groupBox.fields[3] as GroupBox;
      expectVisited(box2);
      expectVisited(box2.fields[0]);
    });

    it('can terminate visiting by returning TreeVisitResult.TERMINATE', () => {
      let groupBox = createVisitStructure();
      groupBox.visitFields(field => {
        field['hasBeenVisited'] = true;
        if (field['toSkip']) {
          return TreeVisitResult.TERMINATE;
        }
        return TreeVisitResult.CONTINUE;
      });

      expectVisited(groupBox);
      expectVisited(groupBox.fields[0]);
      expectVisited(groupBox.fields[1]);
      let box1 = groupBox.fields[2] as GroupBox;
      expectVisited(box1);
      expectNotVisited(box1.fields[0]);
      let radioButtonGroup = box1.fields[1] as RadioButtonGroup<any>;
      expectNotVisited(radioButtonGroup);
      expectNotVisited(radioButtonGroup.fields[0]);
      expectNotVisited(radioButtonGroup.fields[1]);
      let box2 = groupBox.fields[3] as GroupBox;
      expectNotVisited(box2);
      expectNotVisited(box2.fields[0]);

      // reset visited flag
      groupBox.visitFields(field => {
        field['hasBeenVisited'] = false;
      });

      groupBox.visitFields(field => {
        field['hasBeenVisited'] = true;
        if (field instanceof RadioButtonGroup) {
          return TreeVisitResult.TERMINATE;
        }
        return TreeVisitResult.CONTINUE;
      });

      expectVisited(groupBox);
      expectVisited(groupBox.fields[0]);
      expectVisited(groupBox.fields[1]);
      expectVisited(box1);
      expectVisited(box1.fields[0]);
      expectVisited(radioButtonGroup);
      expectNotVisited(radioButtonGroup.fields[0]);
      expectNotVisited(radioButtonGroup.fields[1]);
      expectNotVisited(box2);
      expectNotVisited(box2.fields[0]);

      // reset visited flag
      groupBox.visitFields(field => {
        field['hasBeenVisited'] = false;
      });

      groupBox.visitFields(field => {
        field['hasBeenVisited'] = true;
        return TreeVisitResult.TERMINATE;
      });

      expectVisited(groupBox);
      expectNotVisited(groupBox.fields[0]);
      expectNotVisited(groupBox.fields[1]);
      expectNotVisited(box1);
      expectNotVisited(box1.fields[0]);
      expectNotVisited(radioButtonGroup);
      expectNotVisited(radioButtonGroup.fields[0]);
      expectNotVisited(radioButtonGroup.fields[1]);
      expectNotVisited(box2);
      expectNotVisited(box2.fields[0]);
    });
  });

  describe('visitParentFields', () => {
    it('visits parent fields of non-widgets as well', () => {
      let groupBox = createMixedVisitingStructure();
      let tileStringField = groupBox.widget('TileBox', GroupBox).fields[0];
      tileStringField.visitParentFields(field => {
        field['hasBeenVisited'] = true;
      });

      expectNotVisited(tileStringField);
      expectVisited(groupBox.widget('TileBox', GroupBox));
      expectVisited(groupBox.fields[0]);
      expectVisited(groupBox);
      expectNotVisited(groupBox.fields[1]);
      expectNotVisited(groupBox.widget('MenuField', FormField));
    });

    it('does not visits parent fields of non-widgets if limitToSameFieldTree is true', () => {
      let groupBox = createMixedVisitingStructure();
      let tileStringField = groupBox.widget('TileBox', GroupBox).fields[0];
      tileStringField.visitParentFields(field => {
        field['hasBeenVisited'] = true;
      }, {limitToSameFieldTree: true});

      expectNotVisited(tileStringField);
      expectVisited(groupBox.widget('TileBox', GroupBox));
      expectNotVisited(groupBox.fields[0]);
      expectNotVisited(groupBox);
      expectNotVisited(groupBox.fields[1]);
      expectNotVisited(groupBox.widget('MenuField', FormField));
    });
  });

  describe('aria properties', () => {
    let formField: SpecFormField;

    beforeEach(() => {
      let model = helper.createFieldModel();
      formField = createFormField(model);
    });

    it('has aria-required set to true if mandatory', () => {
      formField.render();
      expect(formField.$field).not.toHaveAttr('aria-required');

      formField.setMandatory(true);
      expect(formField.$field).toHaveAttr('aria-required', 'true');
    });

    it('adds aria-description when masked', () => {
      formField.setEnabled(false);
      formField.setDisabledStyle(Widget.DisabledStyle.MASKED);
      formField.render();
      expect(formField.$field.attr('aria-description')).toContain('YouAreNotAllowedToReadThisData');
      expect(formField.$field.attr('aria-describedby')).toBeFalsy();

      formField.setTooltipText('tooltip text');
      expect(formField.$field.attr('aria-description')).toContain('YouAreNotAllowedToReadThisData');
      expect(formField.$field.attr('aria-description')).toContain('tooltip text');

      formField.setTooltipText(null);
      formField.addErrorStatus(Status.ok('status message'));
      expect(formField.$field.attr('aria-description')).toContain('YouAreNotAllowedToReadThisData');
      expect(formField.$field.attr('aria-description')).toContain('status message');

      formField.clearErrorStatus();
      formField.setEnabled(true);
      expect(formField.$field.attr('aria-description')).toBeFalsy();

      formField.setEnabled(false);
      formField.setDisabledStyle(Widget.DisabledStyle.DEFAULT);
      expect(formField.$field.attr('aria-description')).toBeFalsy();
    });

    it('adds aria-description if there is a tooltip text', () => {
      formField.tooltipText = 'hello';
      formField.render();
      expect(formField.$field.attr('aria-description')).toBe('hello');
      expect(formField.$field.attr('aria-describedby')).toBeFalsy();

      formField.setTooltipHtmlEnabled(true);
      formField.setTooltipText("this is <b>bold</b> and this ist <i>italic</i>");
      expect(formField.$field.attr('aria-description')).toBe('this is bold and this ist italic');

      formField.setTooltipHtmlEnabled(false);
      formField.setTooltipText(null);
      expect(formField.$field.attr('aria-description')).toBeFalsy();
    });

    it('adds aria-description if there is a non-error status', () => {
      formField.addErrorStatus(Status.ok('status message'));
      formField.render();
      expect(formField.$field.attr('aria-description')).toBe('status message');

      formField.setTooltipText('tooltip'); // Won't modify description
      expect(formField.$field.attr('aria-description')).toBe('status message');

      formField.clearErrorStatus();
      expect(formField.$field.attr('aria-description')).toBe('tooltip');

      formField.setTooltipText(null);
      expect(formField.$field.attr('aria-description')).toBeFalsy();

      formField.addErrorStatus(Status.ok('error status'));
      expect(formField.$field.attr('aria-description')).toBe('error status');

      formField.clearErrorStatus();
      expect(formField.$field.attr('aria-description')).toBeFalsy();

      formField.addErrorStatus(Status.error('error status'));
      expect(formField.$field.attr('aria-description')).toBeFalsy();

      formField.setTooltipText('tooltip');
      expect(formField.$field.attr('aria-description')).toBeFalsy();

      formField.clearErrorStatus();
      expect(formField.$field.attr('aria-description')).toBe('tooltip');
    });

    it('adds aria-invalid and aria-errormessage if there is an error status', () => {
      formField.addErrorStatus(Status.error('error status'));
      formField.render();
      expect(formField.$field.attr('aria-invalid')).toBe('true');
      expect(formField.$field.attr('aria-errormessage')).toBe(formField.fieldStatus.tooltip.$content.attr('id'));

      formField.clearErrorStatus();
      expect(formField.$field.attr('aria-invalid')).toBeFalsy();

      formField.addErrorStatus(Status.ok('ok status'));
      expect(formField.$field.attr('aria-invalid')).toBeFalsy();

      formField.addErrorStatus(Status.error('error status'));
      expect(formField.$field.attr('aria-invalid')).toBe('true');
      expect(formField.$field.attr('aria-errormessage')).toBe(formField.fieldStatus.tooltip.$content.attr('id'));
    });

    it('has aria-labelledby set to link label with field', () => {
      let formField = scout.create(StringField, {
        parent: session.desktop,
        label: 'hello'
      });
      formField.render();
      expect(formField.$field).toHaveAttr('aria-labelledby', formField.$label.attr('id'));
      expect(formField.$field.attr('aria-label')).toBeFalsy();

      formField.setLabel(null);
      expect(formField.$field.attr('aria-labelledby')).toBeFalsy();
      expect(formField.$field.attr('aria-label')).toBeFalsy();

      formField.setLabel('hallo');
      expect(formField.$field).toHaveAttr('aria-labelledby', formField.$label.attr('id'));
      expect(formField.$field.attr('aria-label')).toBeFalsy();
    });

    it('has aria-labelledby even if label is invisible', () => {
      let formField = scout.create(StringField, {
        parent: session.desktop,
        label: 'hello',
        labelVisible: false
      });
      formField.render();
      expect(formField.$field).toHaveAttr('aria-labelledby', formField.$label.attr('id'));
      expect(formField.$field.attr('aria-label')).toBeFalsy();

      formField.setLabel(null);
      expect(formField.$field.attr('aria-labelledby')).toBeFalsy();
      expect(formField.$field.attr('aria-label')).toBeFalsy();

      formField.setLabel('hallo');
      expect(formField.$field).toHaveAttr('aria-labelledby', formField.$label.attr('id'));
      expect(formField.$field.attr('aria-label')).toBeFalsy();
    });

    it('has aria-label set if label position is on field', () => {
      let formField = scout.create(TileField, { // StringField uses a native placeholder and does not require a label
        parent: session.desktop,
        tileGrid: {
          objectType: TileGrid,
          selectable: true
        },
        labelPosition: FormField.LabelPosition.ON_FIELD,
        label: 'hello'
      });
      formField.render();
      expect(formField.$field).toHaveAttr('aria-label', 'hello');
      expect(formField.$field.attr('aria-labelledby')).toBeFalsy();
    });

    it('has neither aria-label nor aria-labelledby set if field has a role that does not support labels', () => {
      formField.render();
      expect(formField.$field.attr('aria-label')).toBeFalsy();
      expect(formField.$field.attr('aria-labelledby')).toBeFalsy();

      formField.setLabel('hallo');
      expect(formField.$field.attr('aria-label')).toBeFalsy();
      expect(formField.$field.attr('aria-labelledby')).toBeFalsy();

      formField.remove();
      formField.render();
      expect(formField.$field.attr('aria-label')).toBeFalsy();
      expect(formField.$field.attr('aria-labelledby')).toBeFalsy();

      formField.setLabelPosition(FormField.LabelPosition.ON_FIELD);
      expect(formField.$field.attr('aria-label')).toBeFalsy();
      expect(formField.$field.attr('aria-labelledby')).toBeFalsy();

      formField.remove();
      formField.render();
      expect(formField.$field.attr('aria-label')).toBeFalsy();
      expect(formField.$field.attr('aria-labelledby')).toBeFalsy();
    });
  });

  describe('validationResultProvider', () => {
    class CustomValidationResultProvider extends FormFieldValidationResultProvider {
    }

    it('can be replaced using init model', () => {
      let field = scout.create(StringField, {
        parent: session.desktop
      });
      expect(field.validationResultProvider).toBeInstanceOf(FormFieldValidationResultProvider);
      expect(field.validationResultProvider).not.toBeInstanceOf(CustomValidationResultProvider);

      field = scout.create(StringField, {
        parent: session.desktop,
        validationResultProvider: CustomValidationResultProvider
      });
      expect(field.validationResultProvider).toBeInstanceOf(CustomValidationResultProvider);
    });

    it('can be replaced using setter', () => {
      let field = scout.create(StringField, {
        parent: session.desktop
      });
      expect(field.validationResultProvider).not.toBeInstanceOf(CustomValidationResultProvider);
      field.setValidationResultProvider(CustomValidationResultProvider);
      expect(field.validationResultProvider).toBeInstanceOf(CustomValidationResultProvider);

      field = scout.create(StringField, {
        parent: session.desktop
      });
      let provider = scout.create(CustomValidationResultProvider, {field});
      field.setValidationResultProvider(provider);
      expect(field.validationResultProvider).toBe(provider);
    });
  });

  describe('addFieldContainer', () => {
    it('appends field container to container', () => {
      let field = createFormField(helper.createFieldModel());
      field.render();
      expect(field.$container.has(field.$fieldContainer[0]).length > 0).toBe(true);

      field._removeField();
      expect(field.$fieldContainer).toBe(null);

      let $fieldContainer = field.$container.makeDiv();
      field.addFieldContainer($fieldContainer);
      expect($fieldContainer[0]).toBe(field.$fieldContainer[0]);
      expect(field.$container.has(field.$fieldContainer[0]).length > 0).toBe(true);
    });

    it('ensures field container is before status', () => {
      let field = createFormField(helper.createFieldModel());
      field.render();
      expect(field.$container.has(field.$fieldContainer[0]).length > 0).toBe(true);
      expect(field.$fieldContainer.next()[0]).toBe(field.$status[0]);

      field._removeField();
      expect(field.$fieldContainer).toBe(null);
      expect(field.$status).toBeTruthy();

      let $fieldContainer = field.$container.makeDiv();
      field.addFieldContainer($fieldContainer);
      expect($fieldContainer[0]).toBe(field.$fieldContainer[0]);
      expect(field.$container.has(field.$fieldContainer[0]).length > 0).toBe(true);
      expect(field.$fieldContainer.next()[0]).toBe(field.$status[0]);

      // Still valid after re-rendering
      field.remove();
      field.render();
      expect(field.$container.has(field.$fieldContainer[0]).length > 0).toBe(true);
      expect(field.$fieldContainer.next()[0]).toBe(field.$status[0]);

      field._removeField();
      field._removeStatus();
      expect(field.$fieldContainer).toBe(null);
      expect(field.$status).toBe(null);
    });
  });
});
