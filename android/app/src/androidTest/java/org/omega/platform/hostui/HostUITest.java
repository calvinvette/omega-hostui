package org.omega.platform.hostui;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.security.NetworkSecurityPolicy;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.InputStream;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class HostUITest {
    @Test
    public void loadsBundledHostUI() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("org.omega.platform.hostui", app.getPackageName());
        assertFalse(NetworkSecurityPolicy.getInstance().isCleartextTrafficPermitted());
        try (InputStream index = app.getAssets().open("public/index.html")) {
            assertTrue("Missing the bundled HostUI entry point", index.read() != -1);
        }
    }
}
