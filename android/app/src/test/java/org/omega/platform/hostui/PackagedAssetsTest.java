package org.omega.platform.hostui;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.Test;

public class PackagedAssetsTest {
    @Test
    public void webAssetsMatchTheBuild() throws Exception {
        Path build = Path.of("../../dist");
        Path assets = Path.of("src/main/assets/public");
        assertTrue("Run npm run mobile:sync first", Files.isRegularFile(build.resolve("index.html")));
        try (var files = Files.walk(build)) {
            for (Path file : files.filter(Files::isRegularFile).toList()) {
                Path packaged = assets.resolve(build.relativize(file));
                assertEquals("Stale HostUI asset " + packaged, -1L, Files.mismatch(file, packaged));
            }
        }
    }
}
