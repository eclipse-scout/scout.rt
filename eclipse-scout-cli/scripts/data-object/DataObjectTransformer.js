// noinspection JSValidateJSDoc,JSUnresolvedReference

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

const {
  isArrayLiteralExpression, isArrayTypeNode, isAsExpression, isCallExpression, isClassDeclaration, isDecorator, isEnumDeclaration, isIdentifier, isIndexedAccessTypeNode, isLiteralTypeNode, isNewExpression,
  isNoSubstitutionTemplateLiteral, isNumericLiteral, isObjectLiteralExpression, isParenthesizedExpression, isParenthesizedTypeNode, isPrefixUnaryExpression, isPropertyAccessExpression, isPropertyAssignment,
  isPropertyDeclaration, isPropertySignatureDeclaration, isQualifiedName, isSatisfiesExpression, isStringLiteral, isTemplateExpression, isTypeAliasDeclaration, isTypeLiteralNode, isTypeOperatorNode,
  isTypeQueryNode, isTypeReferenceNode, isUnionTypeNode, isVariableDeclaration, SyntaxKind
} = require('typescript/ast');
const path = require('node:path');
const {Meaning} = require('./TypeReferenceResolver');
const {scoutNamespace} = require('../constants');
const CONSTANT_PATTERN = /^[A-Z_0-9]+$/;
const BUILT_IN_TYPES = new Set(['Array', 'Blob', 'Boolean', 'Date', 'File', 'Map', 'Number', 'Object', 'Set', 'String']);
const READONLY_TYPES = new Map([['ReadonlyArray', 'Array'], ['ReadonlyMap', 'Map'], ['ReadonlySet', 'Set']]);
const WRAPPER_TYPES = new Set(['NonNullable', 'Partial', 'Readonly', 'Required']); // utility types which are replaced by their type argument
// bigint is not supported
const PRIMITIVE_KEYWORDS = new Map([[SyntaxKind.StringKeyword, 'String'], [SyntaxKind.NumberKeyword, 'Number'], [SyntaxKind.BooleanKeyword, 'Boolean']]);
const MAX_EVALUATION_DEPTH = 10;
const BASE_DO_ENTITY = 'BaseDoEntity';
const NULL = 'null';
const TYPE_META_DATA_KEY = 'scout.m.t'; // key of the data types in the class metadata (doValueMetaData.TYPE_META_DATA_KEY)

/**
 * Transformer for DataObjects which injects a class decorator to all DOs of a TS file storing the data types of all DO attributes in the class metadata.
 * The decorator expression is:
 * <pre>
 * ((value, context) => { context.metadata["scout.m.t"] = Object.assign(Object.create(context.metadata["scout.m.t"] ?? null), {"attr1": dataType1, "attr2": dataType2}); })
 * </pre>
 * The data types of the attributes of a superclass are inherited (prototype of the object holding the data types).
 * A class is a DO if it has a @typeName decorator or extends BaseDoEntity directly or indirectly.
 * Only DOs with a @typeName decorator are registered in the DataObjectInventory.
 * The modules of the DOs used as attribute types are imported for their side effects (e.g. import "./OtherDo";), as the data types only contain the objectType (see _createTypeReferenceValue):
 * otherwise, the bundler would omit a DO only used as type and it could not be resolved when (de)serializing.
 * DOs extending a class of the transformed file are not imported: the import would be circular and the subclass would be evaluated before its superclass.
 * This allows to transfer the TypeScript data type information to the runtime which is used when (de)serializing a data object (see doValueMetaData).
 *
 * The file is analyzed syntactically. The decorators and the DataObjectInventory registrations are inserted as text into the TS source.
 * The data type values are JavaScript expressions (see _createTypeValue).
 */
module.exports = class DataObjectTransformer {

  /**
   * @param sourceFile {SourceFile} The file to transform.
   * @param moduleResolver {ModuleResolver}
   */
  constructor(sourceFile, moduleResolver) {
    this.sourceFile = sourceFile;
    this.moduleResolver = moduleResolver;
    this.doInventoryAddStatements = [];
    this.dataObjectImports = new Set(); // names of the modules imported for the DOs used as attribute types (see _addDataObjectImport)
    this.importableClasses = new Map(); // ClassDeclaration -> boolean: true if the module of the class is imported when it is used as attribute type (see _isImportableDataObjectClass)
    this.aliasImportModule = null; // name of the module the type alias being resolved is imported from by the transformed file
    this.currentClassTypeParams = null;
    this.resolvingTypeParams = new Set(); // to detect recursive type parameter constraints
    this.resolvingTypeAliases = new Set(); // to detect recursive type aliases
    this.dependencies = new Set(); // paths of the files the transformation depends on: the files of the used declarations, of the followed imports and exports and of the used namespaces. May contain the transformed file.
  }

  /**
   * @param magicString {MagicString} The source of the file. The data type decorators and DataObjectInventory registrations are inserted into it.
   * @returns {Promise<boolean>} true if the source has been changed.
   */
  async transform(magicString) {
    let changed = false;
    for (const statement of this.sourceFile.statements) {
      if (isClassDeclaration(statement)) {
        changed = await this._transformClass(statement, magicString) || changed;
      }
    }
    const statements = [...Array.from(this.dataObjectImports, module => `import ${this._stringLiteral(module)};`), ...this.doInventoryAddStatements];
    if (statements.length) {
      // add the imports and auto-register DO statements after the last statement of the file and terminate it if it has no semicolon
      const lastStatement = this.sourceFile.statements.at(-1);
      const separator = this._isTerminated(lastStatement) ? ' ' : '; ';
      this._insertAfter(magicString, lastStatement.end, separator + statements.join(' '));
      changed = true;
    }
    return changed;
  }

  /**
   * @param statement {Statement}
   * @returns {boolean} true if the given statement ends with a semicolon.
   */
  _isTerminated(statement) {
    return this.sourceFile.text[statement.end - 1] === ';';
  }

  /**
   * @param node {ClassDeclaration}
   * @param magicString {MagicString}
   * @returns {Promise<boolean>} true if a decorator has been added.
   */
  async _transformClass(node, magicString) {
    const typeNameDecorator = node.modifiers?.find(m => isDecorator(m) && isCallExpression(m.expression) && isIdentifier(m.expression.expression) && m.expression.expression.text === 'typeName');
    if (typeNameDecorator) {
      // remember DataObjectInventory.add statement to add at the end to the source file
      const className = node.name?.text;
      const typeName = await this._getTypeNameFromDecorator(typeNameDecorator);
      const namespace = this.moduleResolver.resolveNamespace(this.sourceFile.fileName, this.sourceFile.fileName, this.dependencies);
      this.doInventoryAddStatements.push(this._createDoInventoryAddStatement(className, typeName, namespace));
    } else {
      const superClassFiles = new Set();
      if (!await this._isDataObjectClass(node, new Set(), superClassFiles)) {
        return false; // the transformation does not depend on the superclasses of other classes
      }
      superClassFiles.forEach(file => this.dependencies.add(file));
    }
    const fieldTypes = [];
    this.currentClassTypeParams = this._buildTypeParamMap(node);
    try {
      for (const member of node.members) {
        if (!isPropertyDeclaration(member) || this._isSkipProperty(member)) {
          continue;
        }
        const typeValue = await this._createTypeValueForProperty(member);
        if (typeValue) {
          fieldTypes.push(`${this._stringLiteral(member.name.text)}: ${typeValue}`);
        }
      }
    } finally {
      this.currentClassTypeParams = null; // reset for next class
    }
    if (!fieldTypes.length) {
      return false;
    }
    this._insertFieldTypesDecorator(node, fieldTypes, magicString);
    return true;
  }

  /**
   * Inserts the decorator storing the data types of the attributes in the class metadata before the existing decorators of the class.
   * @param node {ClassDeclaration}
   * @param fieldTypes {string[]} The properties of the object literal holding the data type by attribute name.
   * @param magicString {MagicString}
   */
  _insertFieldTypesDecorator(node, fieldTypes, magicString) {
    const key = this._stringLiteral(TYPE_META_DATA_KEY);
    const decorator = `@((value, context) => { context.metadata[${key}] = Object.assign(Object.create(context.metadata[${key}] ?? null), {${fieldTypes.join(', ')}}); })`;
    const firstDecorator = node.modifiers?.find(m => isDecorator(m));
    this._insertBefore(magicString, firstDecorator ? firstDecorator.getStart(this.sourceFile) : node.getStart(this.sourceFile), decorator + ' ');
  }

  /**
   * Inserts the text by replacing the character before the given position with this character followed by the text.
   * The inserted text is mapped to the position of the replaced character in the source map (magic-string does not map inserted text).
   */
  _insertAfter(magicString, end, text) {
    magicString.update(end - 1, end, magicString.original[end - 1] + text);
  }

  /**
   * Inserts the text by replacing the character at the given position with the text followed by this character.
   * The inserted text is mapped to the position of the replaced character in the source map (magic-string does not map inserted text).
   */
  _insertBefore(magicString, start, text) {
    magicString.update(start, start + 1, text + magicString.original[start]);
  }

  /**
   * @param node {ClassDeclaration}
   * @param visited {Set<ClassDeclaration>} The classes already visited to detect circular inheritance.
   * @param files {Set<string>} Receives the paths of the files the result depends on.
   * @returns {Promise<boolean>} true if the class is BaseDoEntity or extends it directly or indirectly.
   * false if the superclass cannot be resolved (e.g. mixins, property access expressions or JavaScript modules without declaration files).
   */
  async _isDataObjectClass(node, visited, files) {
    if (node.name?.text === BASE_DO_ENTITY) {
      return true;
    }
    if (visited.has(node)) {
      return false;
    }
    visited.add(node);
    const superClass = node.heritageClauses
      ?.find(clause => clause.token === SyntaxKind.ExtendsKeyword)
      ?.types[0]?.expression;
    if (!superClass || !isIdentifier(superClass)) {
      return false;
    }
    const name = superClass.text;
    if (name === BASE_DO_ENTITY) {
      return true;
    }
    if (!this._isDeclaredInFile(node, name)) {
      return false; // global classes like Array or Error
    }
    const declaration = await this._findDeclaration(node, name, Meaning.VALUE, files);
    return !!declaration && isClassDeclaration(declaration) && this._isDataObjectClass(declaration, visited, files);
  }

  /**
   * @param node {ClassDeclaration}
   * @returns Map<string, TypeNode|null> The constraint (or default type if there is no constraint) by type parameter name. Null if the type parameter has neither.
   */
  _buildTypeParamMap(node) {
    const mappings = node.typeParameters
      ?.map(typeParameter => [typeParameter?.name?.text, typeParameter.constraint || typeParameter.defaultType || null])
      ?.filter(mapping => !!mapping[0]);
    return new Map(mappings);
  }

  /**
   * Reads the value passed to the typeName decorator.
   * Supports string literals and references to string constants (e.g. TYPE_NAME or CONSTANTS.TYPE_NAME), also if imported.
   * @param typeNameDecorator {Decorator}
   * @returns {Promise<string|null>} null if the value cannot be detected statically.
   */
  async _getTypeNameFromDecorator(typeNameDecorator) {
    const decoratorArgument = this._unwrapExpression(typeNameDecorator.expression.arguments?.[0]);
    if (!decoratorArgument) {
      return null;
    }
    if (isStringLiteral(decoratorArgument) || isNoSubstitutionTemplateLiteral(decoratorArgument)) {
      return decoratorArgument.text;
    }
    if (!isIdentifier(decoratorArgument) && !isPropertyAccessExpression(decoratorArgument)) {
      return null;
    }
    const value = await this._resolveValue(decoratorArgument);
    const literal = value?.expression || (value?.typeNode && isLiteralTypeNode(value.typeNode) ? value.typeNode.literal : null);
    if (literal && (isStringLiteral(literal) || isNoSubstitutionTemplateLiteral(literal))) {
      return literal.text;
    }
    return null; // rely on the auto-detection of the Scout RT.
  }

  /**
   * @param node {PropertyDeclaration} the node for the DO property.
   * @returns {Promise<string|null>} see _createTypeValue
   */
  _createTypeValueForProperty(node) {
    return node.type ? this._createTypeValue(node.type) : this._createTypeValueFromInitializer(node.initializer);
  }

  /**
   * Creates the data type value of a property without type declaration.
   * The data type is detected from the initializer expression (e.g. prop = 10; or prop = new Set<string>();).
   * @param initializer {Expression|undefined} The initializer of a DO property.
   * @returns {Promise<string|null>} see _createTypeValue
   */
  async _createTypeValueFromInitializer(initializer) {
    if (!initializer) {
      return null;
    }
    if (isParenthesizedExpression(initializer)) {
      return this._createTypeValueFromInitializer(initializer.expression);
    }
    if (isAsExpression(initializer) || isSatisfiesExpression(initializer)) {
      return this._createTypeValue(initializer.type);
    }
    if (isTemplateExpression(initializer)) {
      return 'String';
    }
    const primitiveTypes = this._evaluatePrimitiveValue(initializer);
    if (primitiveTypes) {
      return this._toPrimitiveTypeValue(primitiveTypes);
    }
    if (isNewExpression(initializer) && isIdentifier(initializer.expression)) {
      // treat new Obj<T>() like a declaration of type Obj<T>
      return this._createTypeReferenceTypeValue(initializer.expression, initializer.typeArguments);
    }
    if (isArrayLiteralExpression(initializer)) {
      return this._createFieldMetaData('Array', [await this._createArrayLiteralElementTypeValue(initializer)]);
    }
    return null; // e.g. null, undefined, function calls, object literals
  }

  /**
   * @param arrayLiteral {ArrayLiteralExpression}
   * @returns {Promise<string>} The element type if all elements have the same detectable type, 'null' otherwise.
   */
  async _createArrayLiteralElementTypeValue(arrayLiteral) {
    let elementType = null;
    for (const element of arrayLiteral.elements) {
      const type = await this._createTypeValueFromInitializer(element);
      if (!type || (elementType !== null && elementType !== type)) {
        return NULL; // undetectable or mixed element types
      }
      elementType = type;
    }
    return elementType ?? NULL;
  }

  /**
   * Creates the data type value of a property.
   * @param typeNode {TypeNode} The data type node of a DO property.
   * @returns {Promise<string|null>} A JavaScript expression:
   *   A constructor reference for primitives like number, string, boolean.
   *   A constructor reference for primitive literal types, unions of such literal types and enums (e.g. String for 'a' | 'b').
   *   A constructor reference for built-in types like Map, Set, Date.
   *   A RawFieldMetaData object literal for arrays (having Array type and the element type as type arguments: Array<ElementType>).
   *   A string literal for custom type references not having type arguments in the form of a Scout objectType: "myApp.MySpecialDo".
   *   A RawFieldMetaData object literal for type references having type arguments.
   *   The result for the aliased type for type aliases.
   *   The result for the remaining type for unions with null or undefined (e.g. Date | null).
   *   null (no value) for unsupported types like any, void, unknown, unions and other global types (e.g. Promise).
   */
  async _createTypeValue(typeNode) {
    if (PRIMITIVE_KEYWORDS.has(typeNode.kind) || isLiteralTypeNode(typeNode) || isTypeQueryNode(typeNode)) {
      // number, string, boolean, literal types (e.g. 'a') or typeof MY_CONSTANT
      return this._createPrimitiveTypeValue(typeNode);
    }
    if (isParenthesizedTypeNode(typeNode)) {
      return this._createTypeValue(typeNode.type);
    }
    if (isTypeOperatorNode(typeNode) && typeNode.operator === SyntaxKind.ReadonlyKeyword) {
      // treat readonly Obj[] like Obj[]
      return this._createTypeValue(typeNode.type);
    }
    if (isUnionTypeNode(typeNode)) {
      return this._createUnionTypeValue(typeNode);
    }
    if (isArrayTypeNode(typeNode)) {
      // treat Obj[] like Array<Obj>
      // null element type e.g. for union types ((string | number)[]) or any (any[])
      return this._createFieldMetaData('Array', [await this._createTypeValue(typeNode.elementType) ?? NULL]);
    }
    if (isTypeReferenceNode(typeNode)) {
      return this._createTypeReferenceTypeValue(typeNode.typeName, typeNode.typeArguments);
    }
    return null; // e.g. any, void, unknown
  }

  /**
   * @param typeName {EntityName} The name of the referenced type.
   * @param typeArguments {NodeArray<TypeNode>|undefined}
   * @returns {Promise<string|null>} see _createTypeValue
   */
  async _createTypeReferenceTypeValue(typeName, typeArguments) {
    const name = typeName.text;
    if (this.currentClassTypeParams?.has(name)) {
      return this._createTypeParamTypeValue(name);
    }

    let declaration = null;
    if (this._isDeclaredInFile(typeName, name)) {
      declaration = await this._findDeclaration(typeName, name, Meaning.TYPE);
      if (declaration && isEnumDeclaration(declaration)) {
        return this._toPrimitiveTypeValue(this._evaluateEnum(declaration));
      }
      if (declaration && isTypeAliasDeclaration(declaration)) {
        const outerAliasImportModule = this.aliasImportModule;
        this.aliasImportModule = outerAliasImportModule ?? this._getImportedModule(typeName, name);
        try {
          return await this._createTypeAliasTypeValue(typeArguments, declaration);
        } finally {
          this.aliasImportModule = outerAliasImportModule;
        }
      }
    } else if (WRAPPER_TYPES.has(name)) {
      const typeArg = typeArguments?.[0];
      return typeArg ? this._createTypeValue(typeArg) : null;
    }

    const objectType = await this._createTypeReferenceValue(typeName, declaration);
    if (!objectType || !typeArguments?.length) {
      // no type arguments: directly use the type reference (constructor ref or objectType string)
      return objectType;
    }

    // types with typeArguments like Map<string, number> or Array<MyObject>
    const typeArgs = [];
    for (const typeArg of typeArguments) {
      typeArgs.push(await this._createTypeValue(typeArg) ?? NULL);
    }
    return this._createFieldMetaData(objectType, typeArgs);
  }

  /**
   * Resolves a type parameter of the current DO class to its constraint or default type.
   * @param name {string} The name of the type parameter
   * @returns {Promise<string|null>} see _createTypeValue.
   * null if the type parameter has neither a constraint nor a default or if the constraint is recursive (e.g. T extends Comparable<T>).
   */
  async _createTypeParamTypeValue(name) {
    const typeParamType = this.currentClassTypeParams.get(name);
    if (!typeParamType || this.resolvingTypeParams.has(name)) {
      return null;
    }
    this.resolvingTypeParams.add(name);
    try {
      return await this._createTypeValue(typeParamType);
    } finally {
      this.resolvingTypeParams.delete(name);
    }
  }

  /**
   * @param typeNode {UnionTypeNode}
   * @returns {Promise<string|null>}
   *   The result for the remaining type if the union only consists of one type besides null and undefined (e.g. Date | null).
   *   A constructor reference if the union only consists of primitive types of the same kind (e.g. String for 'a' | 'b').
   *   null otherwise.
   */
  _createUnionTypeValue(typeNode) {
    const types = typeNode.types.filter(type => !this._isNullOrUndefinedType(type));
    if (types.length === 1) {
      return this._createTypeValue(types[0]);
    }
    return this._createPrimitiveTypeValue(typeNode);
  }

  _isNullOrUndefinedType(typeNode) {
    return typeNode.kind === SyntaxKind.UndefinedKeyword || typeNode.kind === SyntaxKind.NullKeyword
      || (isLiteralTypeNode(typeNode) && typeNode.literal.kind === SyntaxKind.NullKeyword);
  }

  /**
   * @param typeArguments {NodeArray<TypeNode>|undefined} The type arguments of the reference.
   * @param declaration {TypeAliasDeclaration}
   * @returns {Promise<string|null>} The result for the aliased type.
   *   For generic type aliases (e.g. EnumObject<typeof MyEnum>) only primitive types can be detected. null for recursive type aliases.
   */
  async _createTypeAliasTypeValue(typeArguments, declaration) {
    if (declaration.typeParameters?.length) {
      return this._toPrimitiveTypeValue(await this._evaluateTypeAliasPrimitiveType(typeArguments, declaration, new Map(), 1));
    }
    if (this.resolvingTypeAliases.has(declaration)) {
      return null;
    }
    const classTypeParams = this.currentClassTypeParams;
    this.currentClassTypeParams = null; // the type parameters of the DO class are not visible in the type alias
    this.resolvingTypeAliases.add(declaration);
    try {
      return await this._createTypeValue(declaration.type);
    } finally {
      this.resolvingTypeAliases.delete(declaration);
      this.currentClassTypeParams = classTypeParams;
    }
  }

  /**
   * Detects if the given type node resolves to a primitive type, a primitive literal type or a union of such types.
   * @param typeNode {TypeNode}
   * @returns {Promise<string|null>} see _toPrimitiveTypeValue
   */
  async _createPrimitiveTypeValue(typeNode) {
    return this._toPrimitiveTypeValue(await this._evaluatePrimitiveType(typeNode, new Map(), 0));
  }

  /**
   * @param primitiveTypes {Set<string>|null} see _evaluatePrimitiveType
   * @returns {string|null} String, Number or Boolean if all types have the same primitive type. null otherwise.
   */
  _toPrimitiveTypeValue(primitiveTypes) {
    return primitiveTypes?.size === 1 ? [...primitiveTypes][0] : null;
  }

  /**
   * Computes the primitive types a type node can have.
   * Supports primitive and literal types, unions, enums, type aliases (also generic ones), typeof of constants and indexed access types of the form T[keyof T].
   *
   * @param typeNode {TypeNode}
   * @param typeArgs {Map<string, {typeNode: TypeNode, typeArgs: Map}>} The type arguments of the generic type aliases currently evaluated.
   * @param depth {number} The current evaluation depth to stop on recursive types.
   * @returns {Promise<Set<string>|null>} The names of the primitive types ('String', 'Number', 'Boolean'). null if the type is not primitive.
   */
  async _evaluatePrimitiveType(typeNode, typeArgs, depth) {
    if (!typeNode || depth > MAX_EVALUATION_DEPTH) {
      return null;
    }
    depth++;
    const keywordKind = PRIMITIVE_KEYWORDS.get(typeNode.kind);
    if (keywordKind) {
      return new Set([keywordKind]);
    }
    if (this._isNullOrUndefinedType(typeNode)) {
      return new Set();
    }
    if (isParenthesizedTypeNode(typeNode)) {
      return this._evaluatePrimitiveType(typeNode.type, typeArgs, depth);
    }
    if (isLiteralTypeNode(typeNode)) {
      return this._evaluatePrimitiveValue(typeNode.literal);
    }
    if (isUnionTypeNode(typeNode)) {
      const primitiveTypes = [];
      for (const type of typeNode.types) {
        primitiveTypes.push(await this._evaluatePrimitiveType(type, typeArgs, depth));
      }
      return this._mergePrimitiveTypes(primitiveTypes);
    }
    if (isTypeQueryNode(typeNode)) {
      // typeof MY_CONSTANT
      return this._evaluateValueType(await this._resolveValue(typeNode.exprName), depth);
    }
    if (isIndexedAccessTypeNode(typeNode)) {
      // T[keyof T]: the types of all values of T
      const indexType = typeNode.indexType;
      if (isTypeOperatorNode(indexType) && indexType.operator === SyntaxKind.KeyOfKeyword && this._isSameTypeReference(typeNode.objectType, indexType.type)) {
        return this._evaluateObjectValueTypes(typeNode.objectType, typeArgs, depth);
      }
      return null;
    }
    if (isTypeReferenceNode(typeNode)) {
      const name = typeNode.typeName.text;
      const typeArg = typeArgs.get(name);
      if (typeArg) {
        return this._evaluatePrimitiveType(typeArg.typeNode, typeArg.typeArgs, depth);
      }
      const declaration = name ? await this._findDeclaration(typeNode, name, Meaning.TYPE) : null;
      if (declaration && isEnumDeclaration(declaration)) {
        return this._evaluateEnum(declaration);
      }
      if (declaration && isTypeAliasDeclaration(declaration)) {
        return this._evaluateTypeAliasPrimitiveType(typeNode.typeArguments, declaration, typeArgs, depth);
      }
    }
    return null;
  }

  /**
   * @param typeArguments {NodeArray<TypeNode>|undefined} The type arguments of the reference to the type alias.
   * @param declaration {TypeAliasDeclaration}
   * @param typeArgs {Map} see _evaluatePrimitiveType
   * @param depth {number} see _evaluatePrimitiveType
   * @returns {Promise<Set<string>|null>} The primitive types of the aliased type.
   */
  _evaluateTypeAliasPrimitiveType(typeArguments, declaration, typeArgs, depth) {
    return this._evaluatePrimitiveType(declaration.type, this._buildTypeArgMap(declaration, typeArguments, typeArgs), depth);
  }

  /**
   * @param typeNode {TypeNode} The object type: a type parameter of a generic type alias or typeof of a constant object, enum or static class property.
   * @param typeArgs {Map} see _evaluatePrimitiveType
   * @param depth {number} see _evaluatePrimitiveType
   * @returns {Promise<Set<string>|null>} The primitive types of all property values of the object type.
   */
  async _evaluateObjectValueTypes(typeNode, typeArgs, depth) {
    if (depth > MAX_EVALUATION_DEPTH) {
      return null;
    }
    depth++;
    if (isTypeReferenceNode(typeNode)) {
      const typeArg = typeArgs.get(typeNode.typeName.text);
      return typeArg ? this._evaluateObjectValueTypes(typeArg.typeNode, typeArg.typeArgs, depth) : null;
    }
    if (!isTypeQueryNode(typeNode)) {
      return null;
    }
    const value = await this._resolveValue(typeNode.exprName);
    if (value?.declaration && isEnumDeclaration(value.declaration)) {
      return this._evaluateEnum(value.declaration);
    }
    if (value?.typeNode && isTypeLiteralNode(value.typeNode)) {
      // declared type (e.g. in declaration files): {readonly A: 'a'; readonly B: 'b'}
      const primitiveTypes = [];
      for (const member of value.typeNode.members) {
        primitiveTypes.push(isPropertySignatureDeclaration(member) ? await this._evaluatePrimitiveType(member.type, new Map(), depth) : null);
      }
      return this._mergePrimitiveTypes(primitiveTypes);
    }
    const objectLiteral = value?.expression;
    if (!objectLiteral || !isObjectLiteralExpression(objectLiteral)) {
      return null;
    }
    return this._mergePrimitiveTypes(objectLiteral.properties.map(property => isPropertyAssignment(property) ? this._evaluatePrimitiveValue(this._unwrapExpression(property.initializer)) : null));
  }

  /**
   * @param value {{typeNode?: TypeNode, expression?: Expression}|null} see _resolveValue
   * @param depth {number} see _evaluatePrimitiveType
   * @returns {Promise<Set<string>|null>} The primitive types of the declared type or of the initializer if there is no declared type.
   */
  async _evaluateValueType(value, depth) {
    if (value?.typeNode) {
      return this._evaluatePrimitiveType(value.typeNode, new Map(), depth);
    }
    return value?.expression ? this._evaluatePrimitiveValue(value.expression) : null;
  }

  /**
   * @param expression {Expression} An initializer or a literal of a literal type.
   * @returns {Set<string>|null}
   */
  _evaluatePrimitiveValue(expression) {
    if (isStringLiteral(expression) || isNoSubstitutionTemplateLiteral(expression)) {
      return new Set(['String']);
    }
    if (isNumericLiteral(expression) || (isPrefixUnaryExpression(expression) && (expression.operator === SyntaxKind.MinusToken || expression.operator === SyntaxKind.PlusToken) && isNumericLiteral(expression.operand))) {
      return new Set(['Number']);
    }
    if (expression.kind === SyntaxKind.TrueKeyword || expression.kind === SyntaxKind.FalseKeyword) {
      return new Set(['Boolean']);
    }
    return null;
  }

  /**
   * @param declaration {EnumDeclaration}
   * @returns {Set<string>|null} The primitive types of all enum members. null for enums with computed values.
   */
  _evaluateEnum(declaration) {
    if (!declaration.members.length) {
      return null;
    }
    return this._mergePrimitiveTypes(declaration.members.map(member => member.initializer
      ? this._evaluatePrimitiveValue(member.initializer)
      : new Set(['Number'])));
  }

  /**
   * @param primitiveTypes {(Set<string>|null)[]}
   * @returns {Set<string>|null} The union of all given primitive types. null if one of them is not primitive.
   */
  _mergePrimitiveTypes(primitiveTypes) {
    if (primitiveTypes.some(primitiveType => !primitiveType)) {
      return null;
    }
    return new Set(primitiveTypes.flatMap(primitiveType => [...primitiveType]));
  }

  /**
   * @param declaration {TypeAliasDeclaration} A generic type alias.
   * @param typeArguments {NodeArray<TypeNode>|undefined} The type arguments of the reference to the type alias.
   * @param typeArgs {Map} The type arguments the type arguments of the reference are evaluated with.
   * @returns {Map} The type arguments by type parameter name of the type alias.
   */
  _buildTypeArgMap(declaration, typeArguments, typeArgs) {
    const typeArgMap = new Map();
    declaration.typeParameters?.forEach((typeParameter, index) => {
      const typeArg = typeArguments?.[index];
      if (typeArg) {
        typeArgMap.set(typeParameter.name.text, {typeNode: typeArg, typeArgs});
      } else if (typeParameter.defaultType) {
        typeArgMap.set(typeParameter.name.text, {typeNode: typeParameter.defaultType, typeArgs: typeArgMap});
      }
    });
    return typeArgMap;
  }

  _isSameTypeReference(typeNode1, typeNode2) {
    return isTypeReferenceNode(typeNode1) && isTypeReferenceNode(typeNode2) && !!typeNode1.typeName.text
      && typeNode1.typeName.text === typeNode2.typeName.text;
  }

  /**
   * Resolves the value of an expression used in typeof (e.g. typeof MY_CONSTANT, typeof MyEnum, typeof MyClass.CONSTANT or typeof MY_OBJECT.property).
   * The declared type is preferred over the initializer, as declaration files (*.d.ts) of built dependencies only contain the declared types of objects.
   * @param entityName {EntityName|PropertyAccessExpression}
   * @returns {Promise<{declaration?: Declaration, typeNode?: TypeNode, expression?: Expression}|null>}
   *   declaration: the declaration for enums and classes.
   *   typeNode: the declared type of constants and properties.
   *   expression: the initializer of constants and properties without declared type.
   */
  async _resolveValue(entityName) {
    if (isIdentifier(entityName)) {
      const declaration = await this._findDeclaration(entityName, entityName.text, Meaning.VALUE);
      if (!declaration) {
        return null;
      }
      if (isVariableDeclaration(declaration)) {
        return this._createValue(declaration.type, declaration.initializer);
      }
      return {declaration};
    }
    let left, name;
    if (isQualifiedName(entityName)) {
      left = await this._resolveValue(entityName.left);
      name = entityName.right.text;
    } else if (isPropertyAccessExpression(entityName) && (isIdentifier(entityName.expression) || isPropertyAccessExpression(entityName.expression))) {
      left = await this._resolveValue(entityName.expression);
      name = entityName.name.text;
    } else {
      return null;
    }
    if (left?.declaration && isEnumDeclaration(left.declaration)) {
      const member = left.declaration.members.find(m => m.name?.text === name);
      return member ? this._createValue(null, member.initializer) : null;
    }
    if (left?.declaration && isClassDeclaration(left.declaration)) {
      const member = left.declaration.members.find(m => isPropertyDeclaration(m) && m.name?.text === name
        && m.modifiers?.some(modifier => modifier.kind === SyntaxKind.StaticKeyword));
      if (!member) {
        return null;
      }
      return this._createValue(member.type, member.initializer);
    }
    if (left?.typeNode && isTypeLiteralNode(left.typeNode)) {
      const member = left.typeNode.members.find(m => isPropertySignatureDeclaration(m) && m.name?.text === name);
      return member?.type ? {typeNode: member.type} : null;
    }
    if (left?.expression && isObjectLiteralExpression(left.expression)) {
      const property = left.expression.properties.find(p => isPropertyAssignment(p) && p.name?.text === name);
      return property ? this._createValue(null, property.initializer) : null;
    }
    return null;
  }

  _createValue(typeNode, initializer) {
    if (typeNode) {
      return {typeNode};
    }
    return initializer ? {expression: this._unwrapExpression(initializer)} : null;
  }

  _unwrapExpression(expression) {
    while (expression && (isAsExpression(expression) || isSatisfiesExpression(expression) || isParenthesizedExpression(expression))) {
      expression = expression.expression;
    }
    return expression || null;
  }

  /**
   * Creates a field metadata object literal. See RawFieldMetaData type.
   * <pre>
   *   { objectType: "myApp.MySpecialDo", typeArgs: [...] }
   * </pre>
   * @param objectType {string}
   * @param typeArgs {string[]}
   * @returns {string}
   */
  _createFieldMetaData(objectType, typeArgs) {
    return `{ objectType: ${objectType}, typeArgs: [${typeArgs.join(', ')}] }`;
  }

  /**
   * Creates the value for a type reference.
   *
   * This is directly the constructor reference for built-in types like Date, Number, String, Map, Set, etc.
   * Or a string literal with the Scout objectType for the type (e.g. "myApp.MySpecialDo").
   *
   * @param typeName {EntityName}
   * @param declaration {Declaration|null} The declaration of the referenced type. null for global types or if it cannot be found.
   * @returns {Promise<string|null>} null for global types which are not supported (e.g. Promise).
   */
  async _createTypeReferenceValue(typeName, declaration) {
    const name = typeName.text;
    if (!this._isDeclaredInFile(typeName, name)) {
      // global type
      const builtInName = READONLY_TYPES.get(name) || name;
      if (BUILT_IN_TYPES.has(builtInName)) {
        return builtInName; // Use directly the constructor for known types like Date, Number, String, Boolean, Map, Set, Array
      }
      if ('Record' === name) {
        return this._stringLiteral(name);
      }
      return null;
    }

    await this._addDataObjectImport(typeName, name, declaration);
    const exportInfo = await this._detectExportInfoFor(typeName, name);
    // Use the objectType as string instead of a constructor reference because:
    // - TS interfaces do not exist at runtime.
    // - Types unknown to the DataObjectInventory are resolved using the namespace, which considers replacements.
    // - Type-only imports (import type) are removed by the transpiler.
    // - The decorator is evaluated during the class definition: the class itself, classes declared further down in the same file and classes of circular imports are not initialized yet.
    return this._stringLiteral(this._createObjectType(exportInfo.namespace, exportInfo.exportName));
  }

  _stringLiteral(value) {
    return JSON.stringify(value);
  }

  /**
   * Creates the qualified object type (e.g. 'myApp.MyDataObject').
   * @param namespace {string} the namespace of the class
   * @param className {string} the name of the class
   * @returns {string} The objectType
   */
  _createObjectType(namespace, className) {
    return (!namespace || namespace === scoutNamespace) ? className : namespace + '.' + className;
  }

  /**
   * Remembers the module to import if the given type is a DO declared in another file: the module the transformed file imports the type
   * or the type alias containing it from (e.g. './OtherDo' or '@eclipse-scout/core').
   * @param typeName {EntityName}
   * @param name {string} The name of the referenced type.
   * @param declaration {Declaration|null} The declaration of the referenced type.
   */
  async _addDataObjectImport(typeName, name, declaration) {
    if (!declaration || !isClassDeclaration(declaration)) {
      return;
    }
    const module = this.aliasImportModule ?? this._getImportedModule(typeName, name);
    if (module && !this.dataObjectImports.has(module) && await this._isImportableDataObjectClass(declaration)) {
      this.dataObjectImports.add(module);
    }
  }

  /**
   * @param declaration {ClassDeclaration}
   * @returns {Promise<boolean>} true if the class is a DO declared in another file which neither is nor extends a class of the transformed file.
   */
  async _isImportableDataObjectClass(declaration) {
    let importable = this.importableClasses.get(declaration);
    if (importable === undefined) {
      const classes = new Set(); // receives the class and its superclasses
      importable = !this._isInTransformedFile(declaration)
        && await this._isDataObjectClass(declaration, classes, this.dependencies)
        && ![...classes].some(clazz => this._isInTransformedFile(clazz));
      this.importableClasses.set(declaration, importable);
    }
    return importable;
  }

  /**
   * @param node {Node}
   * @returns {boolean} true if the node is declared in the transformed file, also if it was parsed separately (e.g. when resolving an import of another file).
   */
  _isInTransformedFile(node) {
    return path.normalize(node.getSourceFile().fileName) === path.normalize(this.sourceFile.fileName);
  }

  /**
   * @param node {Node}
   * @param name {string}
   * @returns {string|undefined} the name of the module the given name is imported from, if the node is in the transformed file.
   */
  _getImportedModule(node, name) {
    if (node.getSourceFile() !== this.sourceFile) {
      return undefined;
    }
    return this._getTypeReferenceResolver(node).detectExportInfoOf(name)?.module;
  }

  /**
   * 1. Checks in which Node module the type referenced by name is declared.
   * 2. Resolves the Scout JS namespace and exported name of the referenced type.
   *
   * @param node {Node} The node using the name. Its file determines the imports.
   * @param name {string} The name of the referenced type.
   * @returns {Promise<{namespace: string|null;exportName: string|null}>} The namespace of the module that contains the given type.
   */
  async _detectExportInfoFor(node, name) {
    const typeReferenceResolver = this._getTypeReferenceResolver(node);
    const exportInfo = typeReferenceResolver.detectExportInfoOf(name);
    const exportName = exportInfo?.exportName || name;
    let declaringFile = typeReferenceResolver.sourceFile.fileName;
    if (exportInfo?.module) {
      // imported from another file: use the file the module name resolves to
      declaringFile = (await this.moduleResolver.resolveModule(exportInfo.module, declaringFile)).resolvedModule?.resolvedFileName;
    }
    const namespace = declaringFile ? this.moduleResolver.resolveNamespace(declaringFile, this.sourceFile.fileName, this.dependencies) : null;
    return {namespace, exportName};
  }

  /**
   * @param node {Node}
   * @param name {string}
   * @returns {boolean} true if the name is imported or declared in the file containing the given node.
   */
  _isDeclaredInFile(node, name) {
    return this._getTypeReferenceResolver(node).isDeclaredInFile(name);
  }

  /**
   * @param node {Node}
   * @param name {string} A name imported or declared in the file containing the given node.
   * @param meaning {string} see TypeReferenceResolver.Meaning
   * @param files {Set<string>} Receives the paths of the files the lookup depends on. Default is the dependencies of the transformation.
   * @returns {Promise<Declaration|null>} see TypeReferenceResolver.findDeclaration
   */
  async _findDeclaration(node, name, meaning, files = this.dependencies) {
    const typeReferenceResolver = this._getTypeReferenceResolver(node);
    const declaration = await typeReferenceResolver.findDeclaration(name, meaning, files);
    files.add(typeReferenceResolver.sourceFile.fileName); // e.g. the file of a superclass declaring the next superclass
    return declaration;
  }

  /**
   * @param node {Node}
   * @returns {TypeReferenceResolver} The resolver for the file containing the given node. This is not the current file for nodes of declarations in other files (e.g. imported type aliases).
   */
  _getTypeReferenceResolver(node) {
    const sourceFile = node?.getSourceFile() || this.sourceFile;
    return this.moduleResolver.getTypeReferenceResolverOfSourceFile(sourceFile);
  }

  /**
   * Skips properties which are static, protected or the name starts with '$' or '_'.
   * Furthermore, constant like properties (consisting of uppercase chars, numbers and underscore) are skipped as well.
   * Properties with private or computed names are skipped too.
   * @param node {PropertyDeclaration}
   * @returns {boolean}
   */
  _isSkipProperty(node) {
    const propertyName = isIdentifier(node.name) || isStringLiteral(node.name) || isNumericLiteral(node.name) ? node.name.text : null;
    if (!propertyName || propertyName.startsWith('_') || propertyName.startsWith('$') || CONSTANT_PATTERN.test(propertyName)) {
      return true;
    }
    return !!node.modifiers?.some(n => n.kind === SyntaxKind.StaticKeyword || n.kind === SyntaxKind.ProtectedKeyword || n.kind === SyntaxKind.AccessorKeyword);
  }

  /**
   * Creates a statement calling DataObjectInventory.add for the given data object name:
   * <pre>
   * window["scout"]["DataObjectInventory"].get().add(className, typeName, objectType);
   * </pre>
   * @param className {string} The local class name of the data object.
   * @param typeName {string|null} The typeName value of the data object (as detected from the @typeName decorator)
   * @param namespace {string|null} The namespace of the current module. Used to build the objectType of the class.
   * @returns {string}
   */
  _createDoInventoryAddStatement(className, typeName, namespace) {
    if (!className) {
      throw new Error('DataObjectInventory.add not supported for anonymous data objects.');
    }
    const typeNameValue = typeName ? this._stringLiteral(typeName) : NULL;
    const objectType = this._stringLiteral(this._createObjectType(namespace, className));
    return `window["${scoutNamespace}"]["DataObjectInventory"].get().add(${className}, ${typeNameValue}, ${objectType});`;
  }
};
