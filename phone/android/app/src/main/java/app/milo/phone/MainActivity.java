package app.milo.phone;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(MiloUpdate.class);
        registerPlugin(MiloNetwork.class);
        registerPlugin(MiloFiles.class);
        registerPlugin(MiloWidgets.class);
        registerPlugin(MiloNews.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
