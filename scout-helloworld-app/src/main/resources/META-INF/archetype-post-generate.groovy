/*
 * Copyright (c) 2010, 2023 BSI Business Systems Integration AG
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 */

import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardOpenOption
import java.security.GeneralSecurityException
import java.security.SecureRandom
import java.text.SimpleDateFormat

//noinspection GrUnresolvedAccess
String artifactId = request.artifactId
//noinspection GrUnresolvedAccess
File outputDirectoryFile = new File(request.outputDirectory as String)
Path projectsDirectoryPath = new File(outputDirectoryFile, artifactId).toPath()
Path parentModulePath = projectsDirectoryPath.resolve(artifactId)
File runConfigsFile = parentModulePath.resolve('run-configs').toFile()

File uiHtmlModuleFile = projectsDirectoryPath.resolve(artifactId.concat('.ui.html')).toFile()
File serverAppDevModuleFile = projectsDirectoryPath.resolve(artifactId.concat('.server.app.dev')).toFile()
File uiAppDevModuleFile = projectsDirectoryPath.resolve(artifactId.concat('.ui.html.app.dev')).toFile()
File serverAppImageModuleFile = projectsDirectoryPath.resolve(artifactId.concat('.server.app.image')).toFile()
File uiAppImageModuleFile = projectsDirectoryPath.resolve(artifactId.concat('.ui.html.app.image')).toFile()
File serverAppZipModuleFile = projectsDirectoryPath.resolve(artifactId.concat('.server.app.zip')).toFile()
File uiAppZipModuleFile = projectsDirectoryPath.resolve(artifactId.concat('.ui.html.app.zip')).toFile()

String osName = System.properties.get('os.name')
log('Starting archetype post processing')
log('Using the following request object:')
//noinspection GrUnresolvedAccess
dumpObject(request)

log('Building on '.concat(osName))
if (osName.toLowerCase().contains('windows')) {
    log('Deleting and renaming files in folder '.concat(runConfigsFile.toString()))
    deleteFile(new File(runConfigsFile, 'js build.sh'))
    deleteFile(new File(runConfigsFile, 'js build.launch'))
    renameFile(new File(runConfigsFile, 'win js build.cmd'), 'js build.cmd')
    renameFile(new File(runConfigsFile, 'win js build.launch'), 'js build.launch')
} else {
    log('Deleting files in folder '.concat(runConfigsFile.toString()))
    deleteFile(new File(runConfigsFile, 'win js build.cmd'))
    deleteFile(new File(runConfigsFile, 'win js build.launch'))

    log('Setting executable permissions')
    new File(runConfigsFile, 'js build.sh').setExecutable(true, false)
}

log('Rename IntelliJ run configs.')
renameFile(new File(runConfigsFile, '[webapp] all.run_.xml'), '[webapp] all.run.xml')
renameFile(new File(runConfigsFile, '[webapp] dev server.run_.xml'), '[webapp] dev server.run.xml')
renameFile(new File(runConfigsFile, '[webapp] dev ui.run_.xml'), '[webapp] dev ui.run.xml')
renameFile(new File(runConfigsFile, 'js build.run_.xml'), 'js build.run.xml')
renameFile(new File(runConfigsFile, 'pnpm-install.run_.xml'), 'pnpm-install.run.xml')
renameFile(new File(uiHtmlModuleFile, 'dotgitignore'), '.gitignore')

if (request.properties.get('skipChangeMeReplacement') != 'true') {
  writeKey(serverAppImageModuleFile, uiAppImageModuleFile)
  writeKey(serverAppZipModuleFile, uiAppZipModuleFile)
  writeKey(serverAppDevModuleFile, uiAppDevModuleFile)
}

log('Post processing done.')

static def deleteFile(File file) {
    if (!file.delete()) {
        throw new RuntimeException('Could not delete file: '.concat(file.toString()))
    }
}

static def renameFile(File file, String newName) {
    if (!file.renameTo(new File(file.getParent(), newName))) {
        throw new RuntimeException('Could not rename file: '.concat(file.toString()))
    }
}

def writeKey(File serverModuleDir, File uiModuleDir) {
    String key = generateKeySafe()
    String configPropertiesPath = 'src/main/resources/config.properties'

    Path uiConfig = new File(uiModuleDir, configPropertiesPath).toPath()
    replaceIn(uiConfig, 'changeme', key)

    Path serverConfig = new File(serverModuleDir, configPropertiesPath).toPath()
    replaceIn(serverConfig, 'changeme', key)
}

static def replaceIn(Path file, String search, String replace) {
    String content = Files.readString(file, StandardCharsets.UTF_8).replace(search, replace)
    Files.writeString(file, content, StandardCharsets.UTF_8, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE)
}

def generateKeySafe() {
    try {
        return generateKey()
    }
    catch (GeneralSecurityException e) {
        log(e.message)
        return "TODO_use_org.eclipse.scout.rt.platform.security.SecurityUtility.createRandomBytes(int)"
    }
}

/**
 * Creates a new key compatible with the Scout Runtime.<br>
 * <b>This method must behave exactly like the one implemented in
 * org.eclipse.scout.rt.platform.security.SecurityUtility#createRandomBytes(int).</b>
 *
 * @return A string containing the base64 encoded key.
 */
static def generateKey() {
  SecureRandom secureRandom = new SecureRandom();
  byte[] rnd = new byte[32];
  secureRandom.nextBytes(rnd);
  Base64.Encoder base64Encoder = Base64.getEncoder()
  return base64Encoder.encodeToString(rnd)
}

def dumpObject(Object o) {
    String message = o.getClass().getName() + ' [\n'

    o.properties.each { property, value ->
        message += '  ' + property + ': ' + value + '\n'
    }
    message += ']\n'
    log(message)
}

def log(String message) {
    //noinspection GrUnresolvedAccess
    if (request.properties.get('debug') != 'true') {
        return
    }
    SimpleDateFormat format = new SimpleDateFormat('yyyy-MM-dd HH:mm:ss')
    message = format.format(new Date()) + ' ' + message + '\n'
    new File('archetype-log.txt').append(message)
}
